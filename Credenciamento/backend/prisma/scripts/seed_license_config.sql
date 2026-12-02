DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM license_config
    WHERE license_key = '8841778f-471b-42dd-9146-978f0fc3de29'
  ) THEN
    RAISE NOTICE 'license_config ja possui a chave de licenca informada. Insercao ignorada.';
  ELSIF EXISTS (
    SELECT 1
    FROM license_config
  ) THEN
    RAISE NOTICE 'license_config ja possui outra configuracao. Insercao ignorada para evitar duplicidade.';
  ELSE
    INSERT INTO license_config (
      public_id,
      license_api_url,
      license_key,
      license_cnpj,
      license_project_slug,
      license_cache_encryption_key,
      license_offline_max_hours,
      environment,
      updated_at
    )
    VALUES (
      'e2f76f0d-6f8d-4c46-b4ad-f1c6c84ecf28',
      'https://lmdsistemasdev.qzz.io',
      '8841778f-471b-42dd-9146-978f0fc3de29',
      '47.645.430/0001-24',
      'credenciamento-online-saas',
      md5(random()::text || clock_timestamp()::text || 'lmd-license-cache')
        || md5(random()::text || clock_timestamp()::text || 'lmd-license-cache-2'),
      72,
      'production',
      CURRENT_TIMESTAMP
    );

    RAISE NOTICE 'license_config inserida com sucesso para credenciamento-online-saas.';
  END IF;
END $$;
