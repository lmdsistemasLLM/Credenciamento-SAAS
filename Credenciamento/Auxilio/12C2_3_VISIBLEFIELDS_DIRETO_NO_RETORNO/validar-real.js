const path = require('path');
const projectRoot = process.env.PROJECT_ROOT;
if (!projectRoot) throw new Error('PROJECT_ROOT ausente');
const backendRoot = path.join(projectRoot, 'backend');
process.chdir(backendRoot);
try { require(path.join(backendRoot, 'node_modules', 'dotenv')).config({ path: path.join(backendRoot, '.env') }); } catch (_) {}

const { PrismaClient } = require(path.join(backendRoot, 'generated', 'prisma-client'));
const prisma = new PrismaClient();
const labelBuilderPath = path.join(backendRoot, 'src', 'saas', 'totem', 'labelBuilder.js');
delete require.cache[require.resolve(labelBuilderPath)];
const { buildLabelModel } = require(labelBuilderPath);
const printerLanguages = require(path.join(backendRoot, 'src', 'saas', 'totem', 'languages'));

function contains(value, text) {
  try { return JSON.stringify(value).toLowerCase().includes(text); } catch { return false; }
}

(async () => {
  const events = await prisma.event.findMany({
    take: 100,
    include: { totemSetting: true, forms: true }
  });
  const event = events.find((e) => String(e?.name || '').toLowerCase().includes('regional ne 2026'));
  if (!event) throw new Error('VALIDACAO_REAL: evento Regional NE 2026 nao encontrado');

  const registrants = await prisma.registrant.findMany({ where: { eventId: event.id }, take: 500 });
  const registrant = registrants.find((r) => contains(r, 'thiago lemos'));
  if (!registrant) throw new Error('VALIDACAO_REAL: THIAGO LEMOS nao encontrado');

  const setting = event.totemSetting;
  if (!setting) throw new Error('VALIDACAO_REAL: TotemSetting nao encontrado');

  const rawSettings = {
    layoutJson: setting.layoutJson || {},
    useLabelPrint: setting.useLabelPrint,
    labelConfigJson: setting.labelConfigJson || {},
    printerConfigJson: setting.printerConfigJson || {}
  };

  const model = buildLabelModel({ registrant, event, totemSettings: rawSettings });
  const fields = Array.isArray(model?.visibleFields) ? model.visibleFields : [];
  console.log('REAL_NAME=', model?.name || '');
  console.log('REAL_COMPANY=', model?.company || '');
  console.log('REAL_VISIBLE_FIELDS=', JSON.stringify(fields));

  const company = fields.find((f) => String(f?.value || '').trim().toUpperCase() === 'UNIFARMA');
  if (!company) throw new Error('VALIDACAO_REAL_FALHOU: UNIFARMA ainda nao apareceu em visibleFields');
  if (String(company?.label || '').trim().toUpperCase() !== 'EMPRESA') {
    throw new Error('VALIDACAO_REAL_FALHOU: UNIFARMA apareceu com label diferente de Empresa');
  }
  const configuredCompany = (Array.isArray(rawSettings.labelConfigJson?.fields) ? rawSettings.labelConfigJson.fields : [])
    .find((f) => String(f?.label || '').trim().toUpperCase() === 'EMPRESA');
  if (configuredCompany?.fieldId && String(company?.fieldId || '') !== String(configuredCompany.fieldId)) {
    throw new Error('VALIDACAO_REAL_FALHOU: Empresa nao preservou o fieldId configurado');
  }

  console.log('VALIDACAO_REAL_EMPRESA_UNIFARMA=OK');
  console.log('VALIDACAO_REAL_VISIBLEFIELDS=OK');

  const resolved = printerLanguages.resolve(rawSettings.printerConfigJson || {});
  if (!resolved?.provider?.buildLabel) throw new Error('VALIDACAO_REAL: provider de impressao sem buildLabel');
  const command = resolved.provider.buildLabel(model, rawSettings.printerConfigJson || {});
  const txt = Buffer.isBuffer(command) ? command.toString('utf8') : String(command || '');
  console.log('REAL_PRINT_LANGUAGE=', resolved?.language || '');
  console.log('REAL_PRINT_HAS_UNIFARMA=', txt.toUpperCase().includes('UNIFARMA'));
  console.log('REAL_PRINT_COMMAND_TRECHO=', txt.slice(0, 4000).replace(/\r?\n/g, ' | '));
  if (!txt.toUpperCase().includes('UNIFARMA')) {
    throw new Error('VALIDACAO_REAL_FALHOU: comando de impressao ainda nao contem UNIFARMA');
  }
  console.log('VALIDACAO_REAL_COMANDO_IMPRESSAO_UNIFARMA=OK');
})()
  .finally(async () => { try { await prisma.$disconnect(); } catch (_) {} })
  .catch((err) => { console.error(err.stack || err.message || err); process.exitCode = 1; });
