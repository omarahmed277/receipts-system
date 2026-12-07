export type OrganizationRole =
  'ADMIN' | 'EMPLOYEE' | 'ACCOUNTANT' | 'SUPERVISOR' | 'COLLECTOR';
export type Permission =
  | 'progress.read'
  | 'finance.read'
  | 'assignment.manage'
  | 'accounts.manage'
  | 'documents.read'
  | 'assigned.read'
  | 'collection.edit'
  | 'assignment.delegate';
export type CommissionMethod = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'MANUAL_AMOUNT';

export interface UserContext {
  user_id: string;
  organization_id: string;
  display_name: string;
  role: OrganizationRole;
  permissions: Permission[];
}

export interface AssignedBatch {
  id: string;
  label: string;
}

export interface AssignedReceipt {
  receipt_id: string;
  assignment_id: string;
  assignment_revision: number;
  original_number: string;
  collector_id: string | null;
  entry_revision: number;
  reported_number: string | null;
  outcome: string | null;
  reported_amount: string | null;
  commission_method: CommissionMethod | null;
  commission_input: string | null;
  notes: string | null;
  locked: boolean;
}

/** Public client RPC surface. Protected table rows and private schemas stay out of client calls. */
export interface Database {
  public: {
    Tables: Record<never, never>;
    Views: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
    Functions: {
      get_current_user_context: { Args: never; Returns: UserContext };
      get_authorized_collectors: {
        Args: { p_after?: string };
        Returns: { id: string; display_name: string }[];
      };
      get_assigned_batches: {
        Args: { p_after?: string };
        Returns: AssignedBatch[];
      };
      get_assigned_receipts: {
        Args: { p_batch: string; p_after?: string };
        Returns: AssignedReceipt[];
      };
      create_assignment: {
        Args: {
          p_batch: string;
          p_receipt: string | null;
          p_reporter: string;
          p_collector: string | null;
        };
        Returns: string;
      };
      delegate_assignment: {
        Args: { p_assignment: string; p_collector: string; p_revision: number };
        Returns: number;
      };
      revoke_assignment: {
        Args: { p_assignment: string; p_revision: number; p_reason: string };
        Returns: number;
      };
      update_authorized_collection_entry: {
        Args: {
          p_assignment: string;
          p_assignment_revision: number;
          p_entry_revision: number;
          p_reported_number: string | null;
          p_outcome: string | null;
          p_reported_amount: string | null;
          p_commission_method: CommissionMethod | null;
          p_commission_input: string | null;
          p_notes: string | null;
        };
        Returns: number;
      };
      provision_profile: {
        Args: {
          p_profile: string;
          p_display_name: string;
          p_role: OrganizationRole;
          p_reason: string;
        };
        Returns: undefined;
      };
      set_account_access: {
        Args: {
          p_profile: string;
          p_role: OrganizationRole;
          p_enabled: boolean;
          p_reason: string;
        };
        Returns: undefined;
      };
      set_employee_capability: {
        Args: {
          p_profile: string;
          p_capability: 'progress.read' | 'assignment.manage';
          p_allowed: boolean;
          p_reason: string;
        };
        Returns: undefined;
      };
    };
  };
}
