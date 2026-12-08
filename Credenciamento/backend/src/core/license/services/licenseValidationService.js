const {
  AuthorizationError,
  BusinessRuleError,
  NotFoundError
} = require('../../../shared/errors');
const encryptedLicenseCache = require('../cache/encryptedLicenseCache');
const { emitLicenseEvent } = require('../events/licenseEvents');
const httpLicenseProvider = require('../providers/httpLicenseProvider');
const licenseDataRepository = require('../repositories/licenseDataRepository');
const {
  LICENSE_REVALIDATION_INTERVAL_MS,
  LICENSE_TOUCH_PERSIST_INTERVAL_MS
} = require('../types/licenseConstants');
const { LICENSE_EVENT_TYPES } = require('../types/licenseEventTypes');
const { toLicenseStatusDto } = require('../types/licenseDtos');
const {
  LICENSE_STATUSES,
  normalizeLicenseStatus
} = require('../types/licenseStatuses');
const licenseConfigService = require('./licenseConfigService');
const licenseLogService = require('./licenseLogService');
const licenseRuntimeService = require('./licenseRuntimeService');
const { isLicenseBypassed } = require('../licenseBypass');
const {
  decodeTokenHeader,
  verifyLicenseTokenLocally
} = require('./licenseTokenVerifier');
const {
  calculateOfflineUntil,
  detectClockTampering,
  evaluateLicenseAccess,
  parseDate
} = require('./licenseStateEvaluator');

const toSerializableDate = (value) => {
  const parsed = parseDate(value);
  return parsed ? parsed.toISOString() : null;
};

const normalizePersistedLicenseData = (data) => {
  if (!data) {
    return null;
  }

  return {
    ...data,
    status: normalizeLicenseStatus(data.status),
    expiresAt: parseDate(data.expiresAt),
    effectiveBlockAt: parseDate(data.effectiveBlockAt),
    lastOnlineValidation: parseDate(data.lastOnlineValidation),
    offlineUntil: parseDate(data.offlineUntil),
    lastLocalCheckAt: parseDate(data.lastLocalCheckAt),
    clockTamperedAt: parseDate(data.clockTamperedAt),
    createdAt: parseDate(data.createdAt),
    updatedAt: parseDate(data.updatedAt)
  };
};

const toCachePayload = (data) => {
  if (!data) {
    return null;
  }

  return {
    licenseKey: data.licenseKey,
    status: data.status,
    token: data.token,
    expiresAt: toSerializableDate(data.expiresAt),
    effectiveBlockAt: toSerializableDate(data.effectiveBlockAt),
    graceDays: data.graceDays,
    lastOnlineValidation: toSerializableDate(data.lastOnlineValidation),
    lastKnownStatus: data.lastKnownStatus,
    offlineUntil: toSerializableDate(data.offlineUntil),
    lastLocalCheckAt: toSerializableDate(data.lastLocalCheckAt),
    clockTamperedAt: toSerializableDate(data.clockTamperedAt),
    rawResponse: data.rawResponse || null,
    updatedAt: toSerializableDate(data.updatedAt)
  };
};

const createUnconfiguredState = (config = null) => ({
  currentStatus: LICENSE_STATUSES.INACTIVE,
  isAllowed: false,
  offlineMode: false,
  source: 'local',
  checkedAt: new Date(),
  nextValidationAt: null,
  blockReason: 'LICENSE_CONFIG_MISSING',
  lastError: 'Configuracao de licenciamento ausente no banco de dados.',
  requiresOnlineValidation: true,
  clockTampered: false,
  config,
  licenseData: null
});

const getRevalidationIntervalMs = (config) => {
  const minutes = Number(config?.licenseRevalidateMinutes);
  return minutes > 0 ? minutes * 60 * 1000 : LICENSE_REVALIDATION_INTERVAL_MS;
};

// Respostas definitivas do License Control (regra de negocio): bloqueiam na hora.
// Rede, timeout e 5xx contam como "fora do ar" e caem na validacao offline.
const isDefinitiveRejection = (error) => [400, 401, 403, 404].includes(Number(error?.responseStatus));
const isRateLimited = (error) => Number(error?.responseStatus) === 429;

class LicenseValidationService {
  constructor() {
    this.lastTouchPersistAt = null;
    this.revalidationIntervalMs = LICENSE_REVALIDATION_INTERVAL_MS;
  }

  async initialize() {
    return licenseRuntimeService.runInitialization(async () => {
      const config = await licenseConfigService.getCurrentConfig();

      if (!config) {
        const state = createUnconfiguredState(null);
        licenseRuntimeService.replaceState({
          initialized: true,
          bootstrapping: false,
          ...state
        });
        licenseRuntimeService.clearRevalidation();
        return licenseRuntimeService.getState();
      }

      const persistedData = await this.loadPersistedLicenseData(config);
      const provisionalState = this.buildRuntimeState({
        config,
        licenseData: persistedData,
        source: persistedData ? 'local' : 'startup',
        checkedAt: new Date(),
        offlineMode: false,
        lastError: null
      });

      licenseRuntimeService.replaceState({
        initialized: false,
        bootstrapping: true,
        ...provisionalState
      });

      let resolvedState = provisionalState;

      try {
        resolvedState = await this.performRemoteSync('verify', {
          config,
          persistedData,
          requestContext: null,
          payload: { reason: 'startup' },
          source: 'startup',
          allowOffline: true
        });
      } catch (error) {
        resolvedState = this.blockStateFromError(config, persistedData, error);
      }

      licenseRuntimeService.replaceState({
        initialized: true,
        bootstrapping: false,
        ...resolvedState
      });
      this.scheduleRevalidation();

      return licenseRuntimeService.getState();
    });
  }

  scheduleRevalidation(config = licenseRuntimeService.getState().config) {
    this.revalidationIntervalMs = getRevalidationIntervalMs(config);
    licenseRuntimeService.scheduleRevalidation(async () => {
      try {
        const config = await licenseConfigService.getCurrentConfig();

        if (!config) {
          licenseRuntimeService.replaceState({
            ...licenseRuntimeService.getState(),
            ...createUnconfiguredState(null),
            initialized: true,
            bootstrapping: false
          });
          return;
        }

        const persistedData = await this.loadPersistedLicenseData(config);
        await this.performRemoteSync('verify', {
          config,
          persistedData,
          requestContext: null,
          payload: { reason: 'scheduled' },
          source: 'scheduler',
          allowOffline: true
        });
      } catch (error) {
        console.error('[LicenseScheduledValidation]', error.message);
      }
    }, this.revalidationIntervalMs);
  }

  async ensureInitialized() {
    if (!licenseRuntimeService.getState().initialized || licenseRuntimeService.getState().bootstrapping) {
      await this.initialize();
    }

    return licenseRuntimeService.getState();
  }

  async loadPersistedLicenseData(config) {
    const [databaseData, cacheData] = await Promise.all([
      licenseDataRepository.findByLicenseKey(config.licenseKey),
      this.loadCacheSafely(config)
    ]);
    const normalizedDatabaseData = normalizePersistedLicenseData(databaseData);
    const normalizedCacheData = normalizePersistedLicenseData(cacheData);

    if (!normalizedDatabaseData) {
      return normalizedCacheData;
    }

    if (!normalizedCacheData) {
      return normalizedDatabaseData;
    }

    if (normalizedCacheData.licenseKey !== config.licenseKey) {
      return normalizedDatabaseData;
    }

    const databaseUpdatedAt = normalizedDatabaseData.updatedAt?.getTime() || 0;
    const cacheUpdatedAt = normalizedCacheData.updatedAt?.getTime() || 0;

    return cacheUpdatedAt > databaseUpdatedAt
      ? normalizedCacheData
      : normalizedDatabaseData;
  }

  async loadCacheSafely(config) {
    try {
      return await encryptedLicenseCache.load(config.licenseCacheEncryptionKey);
    } catch (error) {
      await licenseLogService.record(LICENSE_EVENT_TYPES.COMMUNICATION_ERROR, {
        status: LICENSE_STATUSES.INACTIVE,
        source: 'cache',
        message: 'Falha ao descriptografar o cache local da licenca.',
        details: {
          error: error.message
        }
      });

      return null;
    }
  }

  buildRuntimeState({
    config,
    licenseData,
    source,
    checkedAt,
    offlineMode,
    lastError,
    requiresOnlineValidation
  }) {
    const normalizedLicenseData = normalizePersistedLicenseData(licenseData);
    const evaluation = evaluateLicenseAccess({
      now: checkedAt || new Date(),
      status: normalizedLicenseData?.status || LICENSE_STATUSES.INACTIVE,
      effectiveBlockAt: normalizedLicenseData?.effectiveBlockAt || null,
      offlineUntil: normalizedLicenseData?.offlineUntil || null,
      clockTamperedAt: normalizedLicenseData?.clockTamperedAt || null,
      requiresOnlineValidation: Boolean(requiresOnlineValidation || normalizedLicenseData?.clockTamperedAt),
      enforceOfflineDeadline: Boolean(offlineMode)
    });

    return {
      currentStatus: evaluation.derivedStatus,
      isAllowed: evaluation.allowed,
      offlineMode: Boolean(offlineMode),
      source,
      checkedAt: checkedAt || new Date(),
      nextValidationAt: this.buildNextValidationAt({
        checkedAt,
        offlineUntil: normalizedLicenseData?.offlineUntil || null,
        offlineMode
      }),
      blockReason: evaluation.reasonCode,
      lastError: lastError || null,
      requiresOnlineValidation: Boolean(requiresOnlineValidation || normalizedLicenseData?.clockTamperedAt),
      clockTampered: Boolean(normalizedLicenseData?.clockTamperedAt),
      config,
      licenseData: normalizedLicenseData
    };
  }

  buildNextValidationAt({ checkedAt, offlineUntil, offlineMode }) {
    const currentDate = parseDate(checkedAt) || new Date();
    const hourlyTarget = new Date(currentDate.getTime() + this.revalidationIntervalMs);
    const offlineDeadline = parseDate(offlineUntil);

    if (offlineMode && offlineDeadline && offlineDeadline < hourlyTarget) {
      return offlineDeadline;
    }

    return hourlyTarget;
  }

  mergeRemoteSnapshot(baseState, remoteState) {
    const normalizedBaseState = normalizePersistedLicenseData(baseState);

    if (!remoteState) {
      return normalizedBaseState;
    }

    return {
      ...(normalizedBaseState || {}),
      status: normalizeLicenseStatus(
        remoteState.status
        || normalizedBaseState?.status
        || LICENSE_STATUSES.INACTIVE
      ),
      token: remoteState.token || normalizedBaseState?.token || null,
      expiresAt: parseDate(
        remoteState.expiresAt
        || normalizedBaseState?.expiresAt
      ),
      effectiveBlockAt: parseDate(
        remoteState.effectiveBlockAt
        || normalizedBaseState?.effectiveBlockAt
      ),
      graceDays: remoteState.graceDays ?? normalizedBaseState?.graceDays ?? null,
      lastOnlineValidation: parseDate(normalizedBaseState?.lastOnlineValidation),
      lastKnownStatus: remoteState.status
        ? normalizeLicenseStatus(remoteState.status)
        : normalizedBaseState?.lastKnownStatus || null,
      offlineUntil: parseDate(normalizedBaseState?.offlineUntil),
      lastLocalCheckAt: parseDate(normalizedBaseState?.lastLocalCheckAt),
      clockTamperedAt: parseDate(normalizedBaseState?.clockTamperedAt),
      rawResponse: remoteState.rawResponse || normalizedBaseState?.rawResponse || null
    };
  }

  buildAuthoritativeRemoteState({
    persistedData,
    activationResponse,
    verificationResponse,
    statusResponse
  }) {
    const tokenStageState = this.mergeRemoteSnapshot(
      persistedData,
      activationResponse || verificationResponse
    );
    const authoritativeState = this.mergeRemoteSnapshot(
      tokenStageState,
      statusResponse
    );

    return {
      ...authoritativeState,
      rawResponse: {
        activate: activationResponse?.rawResponse || null,
        verifyToken: verificationResponse?.rawResponse || null,
        status: statusResponse?.rawResponse || null
      }
    };
  }

  // Ativa quando nao ha token (ou quando pedido); senao revalida o token salvo.
  // Se o verify-token recusar por problema no proprio token, ativa de novo antes de bloquear.
  async synchronizeWithCentral(action, options = {}) {
    const persistedData = normalizePersistedLicenseData(options.persistedData);
    const shouldActivate = action === 'activate' || !persistedData?.token;
    let activationResponse = null;
    let verificationResponse = null;

    if (!shouldActivate) {
      verificationResponse = await httpLicenseProvider.verify(options.config, {
        currentLicenseData: persistedData
      });
    }

    if (shouldActivate || (verificationResponse && !verificationResponse.valid && verificationResponse.tokenProblem)) {
      activationResponse = await httpLicenseProvider.activate(options.config, {
        currentLicenseData: persistedData
      });
    }

    const finalResponse = activationResponse || verificationResponse;
    const remoteState = this.mergeRemoteSnapshot(persistedData, finalResponse);

    return {
      remoteState: {
        ...remoteState,
        // token recusado sem nova ativacao: descarta para a proxima tentativa ativar do zero
        token: finalResponse.valid ? remoteState.token : null,
        rejectionMessage: finalResponse.valid ? null : finalResponse.error || null,
        group: finalResponse.group || persistedData?.rawResponse?.group || null,
        licenseId: finalResponse.licenseId || persistedData?.rawResponse?.licenseId || null,
        rawResponse: {
          activate: activationResponse?.rawResponse || null,
          verifyToken: verificationResponse?.rawResponse || null
        }
      },
      operation: {
        activationExecuted: Boolean(activationResponse),
        verificationExecuted: Boolean(verificationResponse),
        autoActivated: Boolean(activationResponse) && action !== 'activate',
        authoritativeSource: activationResponse ? 'activate' : 'verify-token'
      }
    };
  }

  // Garante uma chave publica que confira o token atual (para a validacao offline).
  // Usa LICENSE_PUBLIC_KEY; se o "kid" do token nao bater, busca a chave atual no License Control.
  async resolvePublicKey(config, token, cachedKey) {
    if (!token) {
      return cachedKey || null;
    }

    const kid = decodeTokenHeader(token)?.kid || null;
    const works = (publicKey) => {
      if (!publicKey) return false;
      const result = verifyLicenseTokenLocally({ token, publicKey });
      return result.valid || !['LICENSE_TOKEN_INVALID', 'LICENSE_PUBLIC_KEY_MISSING'].includes(result.reason);
    };

    if (config.licensePublicKey && works(config.licensePublicKey)) {
      return { kid, publicKey: config.licensePublicKey, source: 'env' };
    }

    if (cachedKey?.publicKey && (!kid || cachedKey.kid === kid) && works(cachedKey.publicKey)) {
      return cachedKey;
    }

    try {
      const fetched = await httpLicenseProvider.fetchPublicKey(config);
      if (works(fetched.publicKey)) {
        return { kid: fetched.kid || kid, publicKey: fetched.publicKey, source: 'remote' };
      }
    } catch (error) {
      console.warn('[LicensePublicKey]', error.message);
    }

    return cachedKey || null;
  }

  async performRemoteSync(action, options = {}) {
    return licenseRuntimeService.runValidation(async () => {
      const config = options.config || await licenseConfigService.getCurrentConfig();

      if (!config) {
        const missingConfigError = new NotFoundError(
          'Configuracao de licenciamento nao encontrada.',
          [],
          { code: 'LICENSE_CONFIG_MISSING' }
        );

        const state = createUnconfiguredState(null);
        licenseRuntimeService.replaceState({
          initialized: true,
          bootstrapping: false,
          ...state
        });
        throw missingConfigError;
      }

      const persistedData = options.persistedData || await this.loadPersistedLicenseData(config);

      try {
        const { remoteState, operation } = await this.synchronizeWithCentral(action, {
          config,
          persistedData,
          payload: options.payload || {}
        });

        return this.persistRemoteState({
          action,
          config,
          persistedData,
          remoteState,
          operation,
          requestContext: options.requestContext || null,
          source: options.source || action
        });
      } catch (error) {
        await licenseLogService.record(LICENSE_EVENT_TYPES.COMMUNICATION_ERROR, {
          status: persistedData?.status || LICENSE_STATUSES.INACTIVE,
          source: options.source || action,
          message: error.message,
          details: {
            action,
            endpoint: error.licenseEndpoint || null,
            method: error.licenseMethod || null,
            responseStatus: error.responseStatus || null,
            responseBody: error.responseBody || null
          },
          requestId: options.requestContext?.requestId || null
        });

        if (isRateLimited(error)) {
          // Limite de chamadas: mantem o ultimo estado valido e tenta no proximo ciclo.
          const keptState = licenseRuntimeService.mergeState({ lastError: 'Limite de consultas ao License Control atingido; mantendo o ultimo estado.' });
          if (!options.allowOffline && !keptState.isAllowed) {
            throw new BusinessRuleError('O License Control pediu para aguardar antes de nova consulta.', [], { code: 'LICENSE_RATE_LIMITED', statusCode: 429 });
          }
          return keptState;
        }

        if (isDefinitiveRejection(error)) {
          // 403/404: licenca nao encontrada, CNPJ nao confere, revogada, vencida... bloqueia com a mensagem.
          return this.persistRemoteState({
            action,
            config,
            persistedData,
            remoteState: {
              ...(persistedData || {}),
              status: LICENSE_STATUSES.BLOCKED,
              token: null,
              rejectionMessage: error.message,
              rawResponse: { error: error.responseBody || null }
            },
            operation: { authoritativeSource: error.licenseEndpoint || action },
            requestContext: options.requestContext || null,
            source: options.source || action
          });
        }

        if (options.allowOffline) {
          return this.enterOfflineMode({
            config,
            persistedData,
            error,
            source: options.source || action
          });
        }

        throw new BusinessRuleError(
          'Nao foi possivel concluir a validacao online da licenca.',
          [],
          {
            code: 'LICENSE_REMOTE_UNAVAILABLE',
            statusCode: 503
          }
        );
      }
    });
  }

  async persistRemoteState({
    action,
    config,
    persistedData,
    remoteState,
    operation,
    requestContext,
    source
  }) {
    const now = new Date();
    const normalizedStatus = normalizeLicenseStatus(remoteState.status);
    const payload = {
      status: normalizedStatus,
      token: remoteState.token === null ? null : (remoteState.token || persistedData?.token || null),
      expiresAt: parseDate(remoteState.expiresAt),
      effectiveBlockAt: parseDate(remoteState.effectiveBlockAt),
      graceDays: remoteState.graceDays ?? null,
      lastOnlineValidation: now,
      lastKnownStatus: normalizedStatus,
      offlineUntil: calculateOfflineUntil({
        now,
        offlineMaxHours: config.licenseOfflineMaxHours,
        expiresAt: remoteState.expiresAt
      }),
      lastLocalCheckAt: now,
      clockTamperedAt: null,
      rawResponse: {
        ...(remoteState.rawResponse || {}),
        group: remoteState.group || null,
        licenseId: remoteState.licenseId || null,
        rejectionMessage: remoteState.rejectionMessage || null,
        publicKey: await this.resolvePublicKey(config, remoteState.token, persistedData?.rawResponse?.publicKey)
      }
    };
    const savedData = normalizePersistedLicenseData(
      await licenseDataRepository.upsertByLicenseKey(config.licenseKey, payload)
    );

    await encryptedLicenseCache.save(
      config.licenseCacheEncryptionKey,
      toCachePayload(savedData)
    );

    const nextState = this.buildRuntimeState({
      config,
      licenseData: savedData,
      source: 'online',
      checkedAt: now,
      offlineMode: false,
      lastError: remoteState.rejectionMessage || null,
      requiresOnlineValidation: false
    });
    const previousState = licenseRuntimeService.getState();

    licenseRuntimeService.replaceState({
      initialized: true,
      bootstrapping: false,
      ...nextState
    });
    this.scheduleRevalidation();

    await this.recordTransitionEvents({
      action,
      operation,
      previousState,
      nextState,
      requestContext,
      source
    });

    return nextState;
  }

  async enterOfflineMode({ config, persistedData, error, source }) {
    const now = new Date();
    let offlineState = this.buildRuntimeState({
      config,
      licenseData: persistedData,
      source: 'offline',
      checkedAt: now,
      offlineMode: true,
      lastError: error.message,
      requiresOnlineValidation: false
    });

    // Fora do ar: alem da janela de 72h, o token salvo precisa passar na assinatura RS256.
    const publicKey = config.licensePublicKey || persistedData?.rawResponse?.publicKey?.publicKey || null;
    if (offlineState.isAllowed && publicKey) {
      const local = verifyLicenseTokenLocally({
        token: persistedData?.token,
        publicKey,
        projectSlug: config.licenseProjectSlug,
        cnpj: config.licenseCnpj,
        effectiveBlockAt: persistedData?.effectiveBlockAt,
        now
      });

      if (!local.valid) {
        offlineState = {
          ...offlineState,
          isAllowed: false,
          currentStatus: LICENSE_STATUSES.BLOCKED,
          blockReason: local.reason,
          lastError: `${error.message} ${local.message}`.trim()
        };
      }
    }

    licenseRuntimeService.replaceState({
      initialized: true,
      bootstrapping: false,
      ...offlineState
    });
    this.scheduleRevalidation();

    if (offlineState.isAllowed) {
      await licenseLogService.record(LICENSE_EVENT_TYPES.OFFLINE_MODE, {
        status: offlineState.currentStatus,
        source,
        message: 'Licenca operando em modo offline dentro da janela permitida.',
        details: {
          offlineUntil: offlineState.licenseData?.offlineUntil || null
        }
      });

      emitLicenseEvent(LICENSE_EVENT_TYPES.OFFLINE_MODE, {
        state: toLicenseStatusDto(offlineState, { revealSensitive: true })
      });
    }

    return offlineState;
  }

  blockStateFromError(config, persistedData, error) {
    const currentDate = new Date();
    return {
      ...this.buildRuntimeState({
        config,
        licenseData: persistedData,
        source: 'error',
        checkedAt: currentDate,
        offlineMode: false,
        lastError: error.message,
        requiresOnlineValidation: true
      }),
      currentStatus: LICENSE_STATUSES.BLOCKED,
      isAllowed: false,
      blockReason: 'LICENSE_STARTUP_VALIDATION_FAILED'
    };
  }

  async recordTransitionEvents({
    action,
    operation,
    previousState,
    nextState,
    requestContext,
    source
  }) {
    const events = [];

    if (operation?.activationExecuted || action === 'activate') {
      events.push({
        eventType: LICENSE_EVENT_TYPES.ACTIVATED,
        message: operation?.autoActivated
          ? 'Licenca ativada automaticamente por ausencia de token local.'
          : 'Licenca ativada com sucesso.'
      });
    }

    events.push({
      eventType: LICENSE_EVENT_TYPES.VALIDATED,
      message: 'Licenca validada com a plataforma central usando o status remoto como autoridade final.'
    });

    if (previousState?.offlineMode && !nextState.offlineMode) {
      events.push({
        eventType: LICENSE_EVENT_TYPES.ONLINE_RESTORED,
        message: 'Comunicacao online restaurada para o licenciamento.'
      });
    }

    if (previousState?.currentStatus !== LICENSE_STATUSES.GRACE && nextState.currentStatus === LICENSE_STATUSES.GRACE) {
      events.push({
        eventType: LICENSE_EVENT_TYPES.GRACE_STARTED,
        message: 'A licenca entrou em periodo de carencia.'
      });
    }

    if (previousState?.currentStatus === LICENSE_STATUSES.GRACE && nextState.currentStatus !== LICENSE_STATUSES.GRACE) {
      events.push({
        eventType: LICENSE_EVENT_TYPES.GRACE_ENDED,
        message: 'O periodo de carencia da licenca foi encerrado.'
      });
    }

    if (nextState.currentStatus === LICENSE_STATUSES.REVOKED) {
      events.push({
        eventType: LICENSE_EVENT_TYPES.REVOKED,
        message: 'A licenca foi revogada pela plataforma central.'
      });
    } else if (nextState.currentStatus === LICENSE_STATUSES.EXPIRED) {
      events.push({
        eventType: LICENSE_EVENT_TYPES.EXPIRED,
        message: 'A licenca esta expirada.'
      });
    } else if (!nextState.isAllowed) {
      events.push({
        eventType: LICENSE_EVENT_TYPES.BLOCKED,
        message: 'A licenca esta bloqueando o acesso a aplicacao.'
      });
    }

    for (const event of events) {
      await licenseLogService.record(event.eventType, {
        status: nextState.currentStatus,
        source,
        message: event.message,
        details: {
          blockReason: nextState.blockReason,
          offlineMode: nextState.offlineMode,
          authoritativeSource: operation?.authoritativeSource || null
        },
        requestId: requestContext?.requestId || null
      });

      emitLicenseEvent(event.eventType, {
        state: toLicenseStatusDto(nextState, { revealSensitive: true }),
        requestContext
      });
    }
  }

  async touchRuntime(requestContext) {
    await this.ensureInitialized();

    const state = licenseRuntimeService.getState();
    const now = new Date();
    const licenseData = normalizePersistedLicenseData(state.licenseData);

    if (!licenseData || !state.config) {
      return state;
    }

    const clockTampered = detectClockTampering({
      now,
      lastLocalCheckAt: licenseData.lastLocalCheckAt
    });

    if (clockTampered) {
      const savedData = normalizePersistedLicenseData(
        await licenseDataRepository.upsertByLicenseKey(state.config.licenseKey, {
          status: licenseData.status,
          token: licenseData.token,
          expiresAt: licenseData.expiresAt,
          effectiveBlockAt: licenseData.effectiveBlockAt,
          graceDays: licenseData.graceDays,
          lastOnlineValidation: licenseData.lastOnlineValidation,
          lastKnownStatus: licenseData.lastKnownStatus,
          offlineUntil: licenseData.offlineUntil,
          lastLocalCheckAt: now,
          clockTamperedAt: now,
          rawResponse: licenseData.rawResponse
        })
      );

      await encryptedLicenseCache.save(
        state.config.licenseCacheEncryptionKey,
        toCachePayload(savedData)
      );

      const blockedState = this.buildRuntimeState({
        config: state.config,
        licenseData: savedData,
        source: 'local',
        checkedAt: now,
        offlineMode: false,
        lastError: 'Alteracao no relogio local detectada.',
        requiresOnlineValidation: true
      });

      licenseRuntimeService.replaceState({
        initialized: true,
        bootstrapping: false,
        ...blockedState
      });

      await licenseLogService.record(LICENSE_EVENT_TYPES.CLOCK_TAMPERED, {
        status: blockedState.currentStatus,
        source: 'middleware',
        message: 'Alteracao de relogio local detectada. Validacao online obrigatoria.',
        requestId: requestContext?.requestId || null
      });

      emitLicenseEvent(LICENSE_EVENT_TYPES.CLOCK_TAMPERED, {
        state: toLicenseStatusDto(blockedState, { revealSensitive: true }),
        requestContext
      });

      return blockedState;
    }

    const evaluation = evaluateLicenseAccess({
      now,
      status: licenseData.status,
      effectiveBlockAt: licenseData.effectiveBlockAt,
      offlineUntil: licenseData.offlineUntil,
      clockTamperedAt: licenseData.clockTamperedAt,
      requiresOnlineValidation: state.requiresOnlineValidation,
      enforceOfflineDeadline: state.offlineMode
    });

    const shouldPersistTouch = !this.lastTouchPersistAt
      || (now.getTime() - this.lastTouchPersistAt.getTime()) >= LICENSE_TOUCH_PERSIST_INTERVAL_MS;
    let nextLicenseData = licenseData;

    if (!evaluation.allowed && evaluation.reasonCode === 'LICENSE_OFFLINE_WINDOW_EXPIRED') {
      nextLicenseData = normalizePersistedLicenseData(
        await licenseDataRepository.upsertByLicenseKey(state.config.licenseKey, {
          status: LICENSE_STATUSES.EXPIRED,
          token: licenseData.token,
          expiresAt: licenseData.expiresAt,
          effectiveBlockAt: licenseData.effectiveBlockAt,
          graceDays: licenseData.graceDays,
          lastOnlineValidation: licenseData.lastOnlineValidation,
          lastKnownStatus: licenseData.lastKnownStatus,
          offlineUntil: licenseData.offlineUntil,
          lastLocalCheckAt: now,
          clockTamperedAt: licenseData.clockTamperedAt,
          rawResponse: licenseData.rawResponse
        })
      );

      await encryptedLicenseCache.save(
        state.config.licenseCacheEncryptionKey,
        toCachePayload(nextLicenseData)
      );
    } else if (!evaluation.allowed && evaluation.reasonCode === 'LICENSE_GRACE_ENDED') {
      nextLicenseData = normalizePersistedLicenseData(
        await licenseDataRepository.upsertByLicenseKey(state.config.licenseKey, {
          status: LICENSE_STATUSES.BLOCKED,
          token: licenseData.token,
          expiresAt: licenseData.expiresAt,
          effectiveBlockAt: licenseData.effectiveBlockAt,
          graceDays: licenseData.graceDays,
          lastOnlineValidation: licenseData.lastOnlineValidation,
          lastKnownStatus: licenseData.lastKnownStatus,
          offlineUntil: licenseData.offlineUntil,
          lastLocalCheckAt: now,
          clockTamperedAt: licenseData.clockTamperedAt,
          rawResponse: licenseData.rawResponse
        })
      );

      await encryptedLicenseCache.save(
        state.config.licenseCacheEncryptionKey,
        toCachePayload(nextLicenseData)
      );
    } else if (shouldPersistTouch) {
      nextLicenseData = normalizePersistedLicenseData(
        await licenseDataRepository.upsertByLicenseKey(state.config.licenseKey, {
          status: licenseData.status,
          token: licenseData.token,
          expiresAt: licenseData.expiresAt,
          effectiveBlockAt: licenseData.effectiveBlockAt,
          graceDays: licenseData.graceDays,
          lastOnlineValidation: licenseData.lastOnlineValidation,
          lastKnownStatus: licenseData.lastKnownStatus,
          offlineUntil: licenseData.offlineUntil,
          lastLocalCheckAt: now,
          clockTamperedAt: licenseData.clockTamperedAt,
          rawResponse: licenseData.rawResponse
        })
      );
      this.lastTouchPersistAt = now;
    }

    const nextState = this.buildRuntimeState({
      config: state.config,
      licenseData: nextLicenseData,
      source: state.source,
      checkedAt: now,
      offlineMode: state.offlineMode,
      lastError: state.lastError,
      requiresOnlineValidation: state.requiresOnlineValidation
    });

    licenseRuntimeService.replaceState({
      initialized: true,
      bootstrapping: false,
      ...nextState
    });

    return nextState;
  }

  async assertAccessAllowed(requestContext) {
    if (isLicenseBypassed()) {
      return { isAllowed: true, bypassed: true };
    }

    const state = await this.touchRuntime(requestContext);

    if (state.isAllowed) {
      return state;
    }

    throw new AuthorizationError(
      'A licenca atual nao permite acesso a aplicacao.',
      [
        {
          field: 'license',
          message: state.blockReason || 'Licenca bloqueada.',
          code: state.blockReason || 'LICENSE_BLOCKED'
        }
      ],
      {
        code: state.blockReason || 'LICENSE_BLOCKED',
        statusCode: 403
      }
    );
  }

  async getStatus(options = {}) {
    await this.ensureInitialized();

    const status = toLicenseStatusDto(licenseRuntimeService.getState(), options);

    if (isLicenseBypassed()) {
      // Homologacao: mostra a situacao real, mas sem bloquear.
      return { ...status, isAllowed: true, status: 'homologacao', blockReason: null, bypassed: true };
    }

    return status;
  }

  async getCurrentLicenseData() {
    await this.ensureInitialized();
    return normalizePersistedLicenseData(licenseRuntimeService.getState().licenseData);
  }

  async verify(options = {}) {
    await this.performRemoteSync('verify', {
      requestContext: options.requestContext || null,
      payload: options.payload || {},
      source: 'verify',
      allowOffline: !options.force
    });

    return toLicenseStatusDto(licenseRuntimeService.getState(), {
      revealSensitive: Boolean(options.revealSensitive)
    });
  }

  async refresh(options = {}) {
    await this.performRemoteSync('refresh', {
      requestContext: options.requestContext || null,
      payload: options.payload || {},
      source: 'refresh',
      allowOffline: !options.force
    });

    return toLicenseStatusDto(licenseRuntimeService.getState(), {
      revealSensitive: Boolean(options.revealSensitive)
    });
  }

  async activate(options = {}) {
    await this.performRemoteSync('activate', {
      requestContext: options.requestContext || null,
      payload: options.payload || {},
      source: 'activate',
      allowOffline: false
    });

    return toLicenseStatusDto(licenseRuntimeService.getState(), {
      revealSensitive: Boolean(options.revealSensitive)
    });
  }

  async clearCache(options = {}) {
    await encryptedLicenseCache.clear();

    await licenseLogService.record(LICENSE_EVENT_TYPES.CACHE_CLEARED, {
      status: licenseRuntimeService.getState().currentStatus,
      source: 'cache',
      message: 'Cache criptografado da licenca removido localmente.',
      requestId: options.requestContext?.requestId || null
    });

    emitLicenseEvent(LICENSE_EVENT_TYPES.CACHE_CLEARED, {
      requestContext: options.requestContext || null
    });

    return {
      cacheCleared: true
    };
  }
}

module.exports = new LicenseValidationService();
