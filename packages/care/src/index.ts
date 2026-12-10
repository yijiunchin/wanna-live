import xiaolu from './seed/xiaolu.json' with { type: 'json' };

export type Role = 'patient' | 'family' | 'case_manager' | 'doctor' | 'caregiver' | 'friend';
export const ROLES: Role[] = ['patient', 'family', 'case_manager', 'doctor', 'caregiver', 'friend'];

/** 預設可見範圍：病人可逐項調整。 */
export type Scope = 'timeline' | 'meds' | 'labs' | 'nutrition' | 'allergy' | 'mood' | 'wall' | 'finance';
export const DEFAULT_SCOPES: Record<Role, Scope[]> = {
  patient: ['timeline', 'meds', 'labs', 'nutrition', 'allergy', 'mood', 'wall', 'finance'],
  family: ['timeline', 'meds', 'nutrition', 'allergy', 'mood', 'wall', 'finance'],
  case_manager: ['timeline', 'meds', 'labs', 'nutrition', 'allergy', 'mood', 'wall'],
  doctor: ['timeline', 'meds', 'labs', 'allergy'],
  caregiver: ['meds', 'nutrition', 'allergy', 'wall'],
  friend: ['mood', 'wall'],
};

export const seed = xiaolu;
export type Seed = typeof xiaolu;
