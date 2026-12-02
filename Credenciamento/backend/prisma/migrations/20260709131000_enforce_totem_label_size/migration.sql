UPDATE "totem_settings"
SET "printer_config_json" = COALESCE("printer_config_json", '{}'::jsonb)
  || jsonb_build_object(
    'labelWidth', 100,
    'labelHeight', 40
  );
