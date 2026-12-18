/** Catalogo documental do SysADV: nenhum status comprova credenciamento. */
export type JudicialSourceCode =
  | 'DJEN'
  | 'TJDFT_JURISDF'
  | 'STJ_CKAN'
  | 'DATAJUD'
  | 'DOMICILIO'
  | 'DATALAKE_CNJ'
  | 'MNI'
  | 'OAB_CNA'
  | 'TPU'
  | 'STF_ABERTO'
  | 'TST_CNDT'
  | 'CNMP_BDP'
  | 'SISBAJUD'
  | 'RENAJUD'
  | 'INFOJUD';
export type JudicialSourceItem = {
  code: JudicialSourceCode;
  name: string;
  capability: string;
  documented: boolean;
  requiresCredential: boolean;
  operationalAdapter: boolean;
  legalNote: string;
  documentation: string;
};
export const JUDICIAL_SOURCES: JudicialSourceItem[] = [
  {
    code: 'DJEN',
    name: 'CNJ - DJEN',
    capability: 'publications',
    documented: true,
    requiresCredential: false,
    operationalAdapter: true,
    legalNote: 'Schema e filtros exigem homologacao; nenhuma ciencia automatica.',
    documentation: 'https://hcomunicaapi.cnj.jus.br/swagger/index.html',
  },
  {
    code: 'TJDFT_JURISDF',
    name: 'TJDFT - JurisDF',
    capability: 'decisions',
    documented: true,
    requiresCredential: false,
    operationalAdapter: true,
    legalNote: 'Pesquisa de jurisprudencia, nao andamento de autos.',
    documentation:
      'https://www.tjdft.jus.br/transparencia/tecnologia-da-informacao-e-comunicacao/dados-abertos/webservice-ou-api',
  },
  {
    code: 'STJ_CKAN',
    name: 'STJ - Dados Abertos',
    capability: 'dataset_catalog',
    documented: true,
    requiresCredential: false,
    operationalAdapter: true,
    legalNote: 'Consulta ao catalogo CKAN; downloads ZIP dependem de validacao adicional.',
    documentation: 'https://dadosabertos.web.stj.jus.br/',
  },
  {
    code: 'DATAJUD',
    name: 'CNJ - DataJud',
    capability: 'process_metadata',
    documented: true,
    requiresCredential: true,
    operationalAdapter: true,
    legalNote: 'Portaria CNJ 374/2026: proibida exploracao comercial. Bloqueado por padrao.',
    documentation: 'https://atos.cnj.jus.br/atos/detalhar/6972',
  },
  {
    code: 'DOMICILIO',
    name: 'Domicilio Judicial Eletronico',
    capability: 'restricted_communications',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'Exige acesso institucional; ciencia e abertura nao automatizadas.',
    documentation: 'https://docs.pdpj.jus.br/servicos-negociais/domicilio-judicial-eletronico/',
  },
  {
    code: 'DATALAKE_CNJ',
    name: 'CNJ - Datalake',
    capability: 'approved_datasets',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'Contrato e autorizacao GeCli obrigatorios.',
    documentation: 'https://docs.pdpj.jus.br/servicos-negociais/GeCli/',
  },
  {
    code: 'MNI',
    name: 'MNI por Tribunal',
    capability: 'restricted_procedural_operations',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'SOAP/WSDL e convenio por tribunal; peticionamento indisponivel.',
    documentation: 'https://www.cnj.jus.br/integracao-para-os-tribunais/',
  },
  {
    code: 'OAB_CNA',
    name: 'OAB - CNA',
    capability: 'lawyer_registration',
    documented: true,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'SOAP exige chave autorizada e convenio.',
    documentation: 'https://www5.oab.org.br/cnaws/service.asmx?op=ConsultaAdvogado',
  },
  {
    code: 'TPU',
    name: 'CNJ - Tabelas Processuais',
    capability: 'reference_codes',
    documented: true,
    requiresCredential: false,
    operationalAdapter: false,
    legalNote: 'Importacao de arquivos oficiais ainda nao desenvolvida.',
    documentation: 'https://www.cnj.jus.br/programas-e-acoes/tabela-processuais-unificadas/',
  },
  {
    code: 'STF_ABERTO',
    name: 'STF - Corte Aberta',
    capability: 'statistical_datasets',
    documented: true,
    requiresCredential: false,
    operationalAdapter: false,
    legalNote: 'Downloads de dados estatisticos; nao inferir API processual.',
    documentation: 'https://noticias.stf.jus.br/',
  },
  {
    code: 'TST_CNDT',
    name: 'TST - CNDT',
    capability: 'certificate_validation',
    documented: false,
    requiresCredential: false,
    operationalAdapter: false,
    legalNote: 'Portal, sem contrato de emissao automatica estabelecido.',
    documentation: 'https://cndt-certidao.tst.jus.br/',
  },
  {
    code: 'CNMP_BDP',
    name: 'CNMP - BDP MP',
    capability: 'institutional_reporting',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'Manual de envio, nao API publica de consulta.',
    documentation: 'https://www.cnmp.mp.br/portal/',
  },
  {
    code: 'SISBAJUD',
    name: 'Sisbajud',
    capability: 'institutional_orders',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'Sem execucao de bloqueios para escritorios.',
    documentation: 'https://www.cnj.jus.br/sisbajud/',
  },
  {
    code: 'RENAJUD',
    name: 'Renajud',
    capability: 'institutional_vehicle_inquiry',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'Uso institucional, sem automacao de ordens.',
    documentation: 'https://www.cnj.jus.br/sistemas/informacoes-sobre-bens-e-pessoas/',
  },
  {
    code: 'INFOJUD',
    name: 'Infojud',
    capability: 'institutional_tax_inquiry',
    documented: false,
    requiresCredential: true,
    operationalAdapter: false,
    legalNote: 'Uso institucional, sem API de consulta de escritorio.',
    documentation: 'https://www.cnj.jus.br/sistemas/informacoes-sobre-bens-e-pessoas/',
  },
];
export function judicialSource(code: string) {
  return JUDICIAL_SOURCES.find((item) => item.code === code);
}
