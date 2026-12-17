export interface DashboardRow {
  id: string
  title: string
  description: string | null
  embed_url: string
  is_active: boolean
  created_at: string
}

export interface UserDashboardRow {
  id: string
  user_id: string
  dashboard_id: string
  is_active: boolean
  created_at: string
}
