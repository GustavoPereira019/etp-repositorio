export type Papel = 'Comum' | 'Admin' | 'Master'
export type StatusAcesso = 'Pendente' | 'Aprovado' | 'Recusado' | 'Bloqueado'
export type NivelAcesso = 'todos' | 'especificos' | 'admin_only'

export interface DashboardRow {
  id: string
  title: string
  titulo?: string | null
  description: string | null
  descricao?: string | null
  embed_url: string
  nome_empresa?: string | null
  nivel_acesso?: NivelAcesso | null
  is_active: boolean
  ativo?: boolean | null
  created_at: string
  criado_em?: string | null
}

export interface UserDashboardRow {
  id: string
  user_id: string
  dashboard_id: string
  is_active: boolean
  ativo?: boolean | null
  created_at: string
}

export interface SolicitacaoAlteracaoRow {
  id: string
  tabela_alvo: string
  registro_id: string
  tipo_solicitacao: string
  dados_novos: Record<string, unknown> | null
  motivo: string | null
  status: string
  solicitante_id: string
  criado_em: string
}

export interface HistoricoAcessoRow {
  id: string
  user_id: string
  data_acesso: string
  ip_ou_agente: string | null
}

export interface SolicitacaoPainelRow {
  id: string
  admin_id: string
  nome_empresa: string
  titulo_painel: string
  descricao: string
  link_referencia: string | null
  dashboard_id?: string | null
  status: 'Pendente' | 'Aprovado' | 'Recusado'
  observacao_master: string | null
  created_at: string
}

export interface SolicitacaoExclusaoUsuarioRow {
  id: string
  admin_id: string
  target_user_id: string
  target_nome: string
  target_email: string
  nome_empresa: string
  motivo: string
  status: 'Pendente' | 'Aprovado' | 'Recusado'
  observacao_master: string | null
  created_at: string
}

export function getDashboardTitle(d: DashboardRow): string {
  return d.titulo || d.title || 'Sem título'
}

export function getDashboardDescription(d: DashboardRow): string | null {
  return d.descricao ?? d.description ?? null
}

export function isDashboardActive(d: DashboardRow): boolean {
  return d.ativo ?? d.is_active ?? false
}

export function isUserDashboardActive(ud: UserDashboardRow): boolean {
  return ud.ativo ?? ud.is_active ?? false
}
