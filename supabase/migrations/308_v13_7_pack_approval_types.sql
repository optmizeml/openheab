-- V13.7 — Pack approval types

ALTER TABLE operator_approvals
  DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;

ALTER TABLE operator_approvals
  ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step',
    'enable_scope',
    'confirm_once',
    'destructive_step',
    'connect_provider',
    'upgrade_required',
    'suggest_goal',
    'suggest_autofix',
    'enable_routine',
    'clarify_routine',
    'routine_action_required',
    'allow_operator',
    'clarify_command',
    'pair_device',
    'install_runtime_node',
    'pack_install_connect_required',
    'pack_install_needs_choice',
    'enable_pack'
  ));

COMMENT ON COLUMN operator_approvals.approval_type IS 'V13.7: Added pack_install_connect_required, pack_install_needs_choice, enable_pack';
