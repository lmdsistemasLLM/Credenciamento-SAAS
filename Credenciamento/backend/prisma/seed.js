const { PrismaClient } = require('../generated/prisma-client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();
const LEGACY_DEFAULT_TENANT_SLUG = ['empresa', 'demo'].join('-');
const LEGACY_DEFAULT_TENANT_ADMIN_EMAIL = ['admin@empresa', 'demo.com'].join('-');

const roleDefinitions = [
  {
    name: 'Super Admin',
    slug: 'super-admin',
    permissions: 'ALL'
  },
  {
    name: 'Admin Empresa',
    slug: 'admin-empresa',
    permissions: [
      'configuracao.visualizar',
      'configuracao.editar',
      'evento.criar',
      'evento.editar',
      'evento.excluir',
      'evento.visualizar',
      'inscricao.visualizar',
      'inscricao.exportar',
      'credenciamento.importar',
      'credenciamento.importacao.visualizar',
      'credenciamento.importacao.baixar_erros',
      'layout.editar',
      'formulario.editar',
      'financeiro.visualizar'
    ]
  },
  {
    name: 'Operador',
    slug: 'operador',
    permissions: [
      'configuracao.visualizar',
      'evento.visualizar',
      'inscricao.visualizar'
    ]
  },
  {
    name: 'Check-in',
    slug: 'check-in',
    permissions: [
      'evento.visualizar',
      'inscricao.visualizar'
    ]
  },
  {
    name: 'Financeiro',
    slug: 'financeiro',
    permissions: [
      'evento.visualizar',
      'inscricao.visualizar',
      'financeiro.visualizar'
    ]
  },
  {
    name: 'Relatorios',
    slug: 'relatorios',
    permissions: [
      'evento.visualizar',
      'inscricao.visualizar',
      'inscricao.exportar'
    ]
  }
];

const permissionDefinitions = [
  { name: 'Criar evento', code: 'evento.criar' },
  { name: 'Editar evento', code: 'evento.editar' },
  { name: 'Excluir evento', code: 'evento.excluir' },
  { name: 'Visualizar evento', code: 'evento.visualizar' },
  { name: 'Visualizar inscricao', code: 'inscricao.visualizar' },
  { name: 'Exportar inscricao', code: 'inscricao.exportar' },
  { name: 'Importar credenciados', code: 'credenciamento.importar' },
  { name: 'Visualizar importacoes', code: 'credenciamento.importacao.visualizar' },
  { name: 'Baixar erros de importacao', code: 'credenciamento.importacao.baixar_erros' },
  { name: 'Editar layout', code: 'layout.editar' },
  { name: 'Editar formulario', code: 'formulario.editar' },
  { name: 'Visualizar financeiro', code: 'financeiro.visualizar' },
  { name: 'Visualizar configuracao', code: 'configuracao.visualizar' },
  { name: 'Editar configuracao', code: 'configuracao.editar' },
  { name: 'Visualizar licenciamento', code: 'licenciamento.visualizar' },
  { name: 'Executar licenciamento', code: 'licenciamento.executar' },
  { name: 'Editar licenciamento', code: 'licenciamento.editar' }
];

async function ensureUser({ email, tenantId, data }) {
  const existingUser = await prisma.user.findFirst({
    where: {
      email,
      tenantId: tenantId ?? null
    }
  });

  if (existingUser) {
    return prisma.user.update({
      where: { id: existingUser.id },
      data
    });
  }

  return prisma.user.create({
    data: {
      email,
      tenantId: tenantId ?? null,
      ...data
    }
  });
}

async function main() {
  console.log('Iniciando o seed do banco de dados...');

  const createdPermissions = {};

  for (const permissionDefinition of permissionDefinitions) {
    const permission = await prisma.permission.upsert({
      where: { code: permissionDefinition.code },
      update: {
        name: permissionDefinition.name,
        description: permissionDefinition.name
      },
      create: {
        name: permissionDefinition.name,
        code: permissionDefinition.code,
        description: permissionDefinition.name
      }
    });

    createdPermissions[permission.code] = permission;
    console.log(`Permissao criada/verificada: ${permission.code}`);
  }

  const createdRoles = {};

  for (const roleDefinition of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { slug: roleDefinition.slug },
      update: {
        name: roleDefinition.name,
        description: roleDefinition.name
      },
      create: {
        name: roleDefinition.name,
        slug: roleDefinition.slug,
        description: roleDefinition.name
      }
    });

    createdRoles[role.slug] = role;
    console.log(`Role criada/verificada: ${role.name}`);
  }

  for (const roleDefinition of roleDefinitions) {
    const role = createdRoles[roleDefinition.slug];
    const permissionCodes = roleDefinition.permissions === 'ALL'
      ? Object.keys(createdPermissions)
      : roleDefinition.permissions;

    for (const permissionCode of permissionCodes) {
      const permission = createdPermissions[permissionCode];

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id
          }
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permission.id
        }
      });
    }
  }

  const existingDemoTenant = await prisma.tenant.findFirst({
    where: {
      OR: [
        { slug: 'empresa-teste' },
        { slug: LEGACY_DEFAULT_TENANT_SLUG }
      ]
    },
    include: {
      settings: true
    }
  });

const tenantPayload = {
  name: 'Empresa Teste',
  slug: 'empresa-teste',
  customDomain: 'empresa-teste.credenciamento.local',
    subdomain: 'empresa-teste',
    isActive: true,
  planStatus: 'active'
};

  const mergedBrandingSettings = {
    ...(existingDemoTenant?.settings?.brandingSettings || {}),
    companyName: 'Empresa Teste'
  };

  const mergedCustomSettings = {
    ...(existingDemoTenant?.settings?.customSettings || {}),
    publicPage: {
      ...(existingDemoTenant?.settings?.customSettings?.publicPage || {}),
      eventTitle: 'Nome do evento'
    }
  };

  const tenantSettingsPayload = {
    brandingSettings: mergedBrandingSettings,
    footerText: 'Desenvolvido por Empresa Teste',
    showWhiteLabel: true,
    timezone: 'America/Sao_Paulo',
    locale: 'pt-BR',
    currency: 'BRL',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: 'HH:mm',
    customSettings: mergedCustomSettings
  };

  const tenant = existingDemoTenant
    ? await prisma.tenant.update({
        where: { id: existingDemoTenant.id },
        data: {
          ...tenantPayload,
          settings: existingDemoTenant.settings
            ? {
                update: tenantSettingsPayload
              }
            : {
                create: tenantSettingsPayload
              }
        }
      })
    : await prisma.tenant.create({
        data: {
          ...tenantPayload,
          settings: {
            create: tenantSettingsPayload
          }
        }
      });

  console.log(`Tenant criado/verificado: ${tenant.name}`);

  const senhaSuperAdmin = await bcrypt.hash('superadmin123', 10);
  const superAdmin = await ensureUser({
    email: 'superadmin@saas.com',
    tenantId: null,
    data: {
      name: 'Super Administrador',
      passwordHash: senhaSuperAdmin,
      roleId: createdRoles['super-admin'].id,
      isActive: true
    }
  });

  console.log(`Usuario Super Admin criado/verificado: ${superAdmin.email}`);

  const senhaAdminTenant = await bcrypt.hash('admin123', 10);
  const legacyTenantAdmin = await prisma.user.findFirst({
    where: {
      tenantId: tenant.id,
      OR: [
        { email: 'admin@empresa-teste.com' },
        { email: LEGACY_DEFAULT_TENANT_ADMIN_EMAIL }
      ]
    }
  });

  if (legacyTenantAdmin && legacyTenantAdmin.email !== 'admin@empresa-teste.com') {
    await prisma.user.update({
      where: { id: legacyTenantAdmin.id },
      data: {
        email: 'admin@empresa-teste.com'
      }
    });
  }

  const adminTenant = await ensureUser({
    email: 'admin@empresa-teste.com',
    tenantId: tenant.id,
    data: {
      name: 'Admin da Empresa Teste',
      passwordHash: senhaAdminTenant,
      roleId: createdRoles['admin-empresa'].id,
      isActive: true
    }
  });

  console.log(`Usuario Admin do Tenant criado/verificado: ${adminTenant.email}`);
  console.log('Seed finalizado com sucesso!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
