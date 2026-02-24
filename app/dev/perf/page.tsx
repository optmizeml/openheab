/**
 * Dev Performance Panel
 * 
 * Shows performance metrics and validation status
 */

import { validateBoot, formatValidationResult } from '@/lib/validation/boot-validator'

export default async function DevPerfPage() {
  const validation = await validateBoot()

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Dev Performance Panel</h1>

      <div className="space-y-6">
        {/* Validation Status */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Boot Validation</h2>
          <div className="bg-gray-100 p-4 rounded">
            <pre className="whitespace-pre-wrap text-sm">
              {formatValidationResult(validation)}
            </pre>
          </div>
        </section>

        {/* Environment Variables */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Environment Variables</h2>
          <div className="bg-gray-100 p-4 rounded">
            <div className="space-y-2">
              <div>
                <strong>Core:</strong>{' '}
                {validation.env.summary.core === 'ok' ? '✅ OK' : '❌ Missing'}
              </div>
              <div>
                <strong>Missing Integrations:</strong>{' '}
                {validation.env.summary.integrations.length > 0
                  ? validation.env.summary.integrations.join(', ')
                  : 'None'}
              </div>
              <div>
                <strong>Warnings:</strong> {validation.env.warnings.length}
              </div>
            </div>
          </div>
        </section>

        {/* Database Status */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Database Status</h2>
          <div className="bg-gray-100 p-4 rounded">
            <div className="space-y-2">
              <div>
                <strong>Tables:</strong>{' '}
                {validation.db.summary.tables.missing === 0
                  ? `✅ ${validation.db.summary.tables.total} tables`
                  : `❌ ${validation.db.summary.tables.missing} missing`}
              </div>
              <div>
                <strong>RLS:</strong>{' '}
                {validation.db.summary.rls.missing === 0
                  ? `✅ ${validation.db.summary.rls.enabled} enabled`
                  : `❌ ${validation.db.summary.rls.missing} missing`}
              </div>
            </div>
          </div>
        </section>

        {/* Connector Status */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Connector Status</h2>
          <div className="bg-gray-100 p-4 rounded">
            <div className="space-y-2">
              <div>
                <strong>Configured:</strong> {validation.connectorStatus.configured}
              </div>
              <div>
                <strong>Missing:</strong> {validation.connectorStatus.missing}
              </div>
              <div className="mt-2">
                <strong>Connectors:</strong>
                <ul className="list-disc list-inside mt-1">
                  {validation.connectorStatus.connectors.map(c => (
                    <li key={c.id}>
                      {c.configured ? '✅' : '❌'} {c.id}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
