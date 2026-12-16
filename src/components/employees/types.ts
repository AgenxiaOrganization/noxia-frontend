export interface EmployeeRow {
  id: number
  name: string
  role: string
  phone: string
  email: string
  salary: number
  commission: number
  active: boolean
  sales: number
  employeeId: string
  activation_code_expires_at?: string | null
  is_activation_code_expired?: boolean
  photo?: string | null
}

// Trois rôles depuis le 2026-12-16 (même liste que Membership.Role côté backend).
export const allRoles = ['administrateur', 'gerant', 'serveur']

export const roleColors: Record<string, string> = {
  administrateur: '#6366f1',
  gerant: '#22c55e',
  serveur: '#3b82f6',
}

export const roleLabels: Record<string, string> = {
  administrateur: 'Administrateur',
  gerant: 'Gérant',
  serveur: 'Serveur',
}

export function roleLabel(role: string | null | undefined): string {
  if (!role) return ''
  return roleLabels[role] ?? role.charAt(0).toUpperCase() + role.slice(1)
}

// Permissions par défaut : miroir de MODULE_PERMISSIONS (companies/permissions.py).
export const defaultRolePermissions: Record<string, string[]> = {
  administrateur: ['ventes', 'stock', 'rapports', 'parametres', 'employes'],
  gerant: ['ventes', 'stock', 'rapports'],
  serveur: ['ventes'],
}
