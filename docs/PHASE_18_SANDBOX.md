# PHASE 18 — SECURE CODE SANDBOX + VERIFIED OUTPUTS

## Overview

Secure code sandbox for executing Python and Node.js code in isolated environments, with output capture and proof bundle integration.

## Features

### Sandbox Execution
- **Python Runtime**: Execute Python 3 code in isolated environment
- **Node.js Runtime**: Execute Node.js code in isolated environment
- **Output Capture**: Capture stdout, stderr, and exit codes
- **Resource Limits**: Timeout and memory limits enforced
- **Security**: Code validation and isolation

### Integration
- **Proof Engine**: Proof bundles include code hashes, output hashes, and execution logs
- **Claim Verification**: Tool for THINK/RESEARCH modes to verify claims by running code

## Files

- `lib/executeos/sandbox/index.ts` - Sandbox execution logic
- `lib/executeos/sandbox/worker.ts` - Sandbox worker for isolated execution
- `app/api/sandbox/execute/route.ts` - Sandbox execution API
- `app/api/sandbox/runs/[runId]/route.ts` - Sandbox run retrieval API
- `supabase/migrations/045_sandbox_runs.sql` - Database schema

## API Endpoints

### POST `/api/sandbox/execute`
Execute code in sandbox.

**Request:**
```json
{
  "code": "print('Hello, World!')",
  "runtime": "python",
  "stdin": "optional input",
  "timeout": 30,
  "memoryLimit": 128,
  "verifyClaim": {
    "claim": "2 + 2 = 4",
    "code": "print(2 + 2 == 4)"
  }
}
```

**Response:**
```json
{
  "run": {
    "id": "sandbox_123",
    "status": "completed",
    "stdout": "Hello, World!",
    "stderr": "",
    "exitCode": 0,
    "executionTime": 100
  },
  "artifacts": [
    {
      "id": "artifact_1",
      "type": "stdout",
      "content": "Hello, World!"
    }
  ],
  "proofBundle": {
    "runId": "sandbox_123",
    "codeHash": "sha256...",
    "outputHash": "sha256...",
    "timestamps": {...},
    "metadata": {...}
  }
}
```

### GET `/api/sandbox/runs/[runId]`
Get sandbox run and artifacts.

**Response:**
```json
{
  "run": {...},
  "artifacts": [...]
}
```

## Database Schema

### `sandbox_runs`
- `id`: Run ID
- `user_id`: User who executed
- `runtime`: python or node
- `code`: Code executed
- `stdin`: Optional input
- `timeout`: Timeout in seconds
- `memory_limit`: Memory limit in MB
- `status`: pending, running, completed, failed, timeout
- `stdout`: Standard output
- `stderr`: Standard error
- `exit_code`: Exit code
- `execution_time`: Execution time in milliseconds
- `error`: Error message if failed

### `sandbox_artifacts`
- `id`: Artifact ID
- `run_id`: Reference to run
- `type`: stdout, stderr, file, log
- `content`: Artifact content
- `path`: Optional file path

## Proof Bundle Structure

```json
{
  "type": "sandbox_execution",
  "runId": "sandbox_123",
  "codeHash": "sha256 hash of code",
  "outputHash": "sha256 hash of output",
  "timestamps": {
    "created": "ISO timestamp",
    "started": "ISO timestamp",
    "completed": "ISO timestamp"
  },
  "metadata": {
    "runtime": "python",
    "exitCode": 0,
    "executionTime": 100,
    "outputLength": 13,
    "errorLength": 0
  },
  "artifacts": {
    "stdout": "Hello, World!",
    "stderr": "",
    "exitCode": 0,
    "executionTime": 100,
    "error": null
  },
  "logs": {
    "stdout": "First 1000 chars...",
    "stderr": "First 1000 chars..."
  }
}
```

## Claim Verification

Tool for THINK/RESEARCH modes to verify claims by running code:

```typescript
const result = await verifyClaimsWithCode(
  'Claim: 2 + 2 = 4',
  'print(2 + 2 == 4)',
  'python',
  userId
)

// Returns:
// {
//   verified: true,
//   explanation: "True",
//   result: { run, artifacts, proofBundle }
// }
```

## Security

- **Code Validation**: Checks for dangerous patterns (file system access, network access, system calls)
- **Resource Limits**: Timeout and memory limits enforced
- **Isolation**: Code runs in isolated container (Docker, Firecracker, etc.)
- **No Persistent State**: Each run is isolated, no shared state

## Dev Verification Checklist

- [ ] Run migration: `045_sandbox_runs.sql`
- [ ] Test sandbox execution endpoint
- [ ] Verify Python code execution
- [ ] Verify Node.js code execution
- [ ] Verify output capture (stdout/stderr)
- [ ] Verify exit code capture
- [ ] Verify failure handling
- [ ] Verify proof bundle includes logs
- [ ] Test claim verification
- [ ] Run tests: `npm test tests/sandbox-execution.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/sandbox-execution.test.ts
```

## Usage

```typescript
// Execute code
const result = await executeInSandbox(
  'print("Hello, World!")',
  'python',
  userId,
  {
    timeout: 30,
    memoryLimit: 128,
  }
)

// Verify claims
const verification = await verifyClaimsWithCode(
  'Claim: 2 + 2 = 4',
  'print(2 + 2 == 4)',
  'python',
  userId
)

// Get run
const run = await getSandboxRun(runId)

// Get artifacts
const artifacts = await getSandboxArtifacts(runId)

// Generate proof bundle
const proofBundle = generateSandboxProofBundle(result)
```

## Production Implementation

In production, the sandbox worker would:
1. Use Docker containers or Firecracker microVMs for isolation
2. Enforce resource limits (CPU, memory, disk)
3. Network isolation (no external access unless explicitly allowed)
4. File system isolation (read-only except for temp directory)
5. Automatic cleanup after execution
