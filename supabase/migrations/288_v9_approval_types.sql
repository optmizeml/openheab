-- V9 — Add new approval types for command pipeline
-- clarify_command, connect_provider, pair_device, install_runtime_node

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
    'allow_operator',
    'clarify_command',
    'pair_device',
    'install_runtime_node'
  ));

COMMENT ON COLUMN operator_approvals.approval_type IS 'V9: Added clarify_command, pair_device, install_runtime_node';
