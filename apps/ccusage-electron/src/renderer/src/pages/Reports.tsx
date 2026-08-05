import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppConfig, CliExecutionResult, ReportOptions } from '@shared/types';
import { AVAILABLE_AGENTS, REPORT_PERIODS } from '@shared/constants';

interface ReportsProps {
  config: AppConfig;
}

type TabKey = 'output' | 'json' | 'raw-command';

export default function Reports(_props: ReportsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [agent, setAgent] = useState(searchParams.get('agent') || 'codex');
  const [period, setPeriod] = useState<ReportOptions['period']>(
    (searchParams.get('period') as ReportOptions['period']) || 'daily'
  );
  const [since, setSince] = useState(searchParams.get('since') || '');
  const [until, setUntil] = useState(searchParams.get('until') || '');
  const [project, setProject] = useState(searchParams.get('project') || '');
  const [asJson, setAsJson] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CliExecutionResult | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('output');

  const updateUrlParams = () => {
    const params: Record<string, string> = { agent, period };
    if (since) params.since = since;
    if (until) params.until = until;
    if (project) params.project = project;
    setSearchParams(params);
  };

  const runReport = async () => {
    updateUrlParams();
    setLoading(true);
    setResult(null);
    try {
      const options: ReportOptions = {
        agent,
        period,
        since: since || undefined,
        until: until || undefined,
        project: project || undefined,
        json: asJson
      };
      const execResult = await window.electronAPI.cli.generateReport(options);
      setResult(execResult);
      setActiveTab(execResult.success && asJson ? 'json' : 'output');
    } catch (err) {
      setResult({
        success: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        exitCode: -1,
        durationMs: 0
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const autoRun = searchParams.get('auto') !== 'false';
    if (autoRun) {
      runReport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getCommand = (): string => {
    const parts = ['ccusage'];
    if (agent) parts.push(agent);
    if (period) parts.push(period);
    if (since) parts.push('--since', since);
    if (until) parts.push('--until', until);
    if (project) parts.push('--project', project);
    if (asJson) parts.push('--json');
    return parts.join(' ');
  };

  const exportOutput = async () => {
    if (!result) return;
    const content = asJson ? result.stdout : `${getCommand()}\n\n${result.stdout}\n\n${result.stderr}`;
    const ext = asJson ? 'json' : 'txt';
    const dialogResult = await window.electronAPI.app.chooseSavePath({
      defaultPath: `ccusage-${agent}-${period}-${Date.now()}.${ext}`,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
    });
    if (!dialogResult.canceled && dialogResult.filePath) {
      const saved = await window.electronAPI.app.saveFile(dialogResult.filePath, content);
      if (!saved) {
        alert('Export failed. You can copy the output manually.');
      }
    }
  };

  return (
    <>
      <div className="content-header">
        <h1>Reports</h1>
        <p>Generate detailed usage and cost reports for AI coding agents</p>
      </div>
      <div className="content-body">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Report Options</div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Agent</label>
              <select
                className="form-select"
                value={agent}
                onChange={(e) => setAgent(e.target.value)}
              >
                {AVAILABLE_AGENTS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Period</label>
              <select
                className="form-select"
                value={period || ''}
                onChange={(e) => setPeriod(e.target.value as ReportOptions['period'])}
              >
                <option value="">(None)</option>
                {REPORT_PERIODS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Since (YYYY-MM-DD)</label>
              <input
                type="date"
                className="form-input"
                value={since}
                onChange={(e) => setSince(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Until (YYYY-MM-DD)</label>
              <input
                type="date"
                className="form-input"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Project Filter</label>
              <input
                type="text"
                className="form-input"
                placeholder="project name (optional)"
                value={project}
                onChange={(e) => setProject(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
              <div className="setting-row" style={{ borderBottom: 'none', padding: 0, width: '100%' }}>
                <div className="setting-info">
                  <h4>Output as JSON</h4>
                  <p>Machine-readable JSON format for programmatic use</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={asJson}
                    onChange={(e) => setAsJson(e.target.checked)}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
            <button className="btn btn-primary" onClick={runReport} disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }} />
                  Running...
                </>
              ) : (
                'Generate Report'
              )}
            </button>
            <button className="btn btn-secondary" onClick={exportOutput} disabled={!result}>
              Export Output
            </button>
          </div>
        </div>

        {result && (
          <div className="card">
            <div className="card-header">
              <div className="card-title">
                Command Result
                <span style={{ marginLeft: '12px' }}>
                  {result.success ? (
                    <span className="badge badge-success">Success</span>
                  ) : (
                    <span className="badge badge-error">Failed (exit {result.exitCode})</span>
                  )}
                  <span className="badge badge-info" style={{ marginLeft: '6px' }}>
                    {result.durationMs}ms
                  </span>
                </span>
              </div>
            </div>

            <div className="tabs">
              <button
                className={`tab-item ${activeTab === 'output' ? 'active' : ''}`}
                onClick={() => setActiveTab('output')}
              >
                {result.stderr ? 'Output & Errors' : 'Output'}
              </button>
              {asJson && result.success && (
                <button
                  className={`tab-item ${activeTab === 'json' ? 'active' : ''}`}
                  onClick={() => setActiveTab('json')}
                >
                  JSON View
                </button>
              )}
              <button
                className={`tab-item ${activeTab === 'raw-command' ? 'active' : ''}`}
                onClick={() => setActiveTab('raw-command')}
              >
                Raw Command
              </button>
            </div>

            {activeTab === 'output' && (
              <div>
                <pre className={`terminal-output ${!result.success ? 'error' : ''}`}>
                  {result.stdout + (result.stderr ? `\n\n--- STDERR ---\n${result.stderr}` : '') || '(no output)'}
                </pre>
              </div>
            )}

            {activeTab === 'json' && asJson && result.success && (
              <pre className="terminal-output">
                {(() => {
                  try {
                    return JSON.stringify(JSON.parse(result.stdout), null, 2);
                  } catch {
                    return result.stdout;
                  }
                })()}
              </pre>
            )}

            {activeTab === 'raw-command' && (
              <div>
                <div className="form-help" style={{ marginBottom: '8px' }}>
                  Copy and paste this into your terminal to run the same report:
                </div>
                <pre className="terminal-output">{getCommand()}</pre>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: '10px' }}
                  onClick={() => navigator.clipboard?.writeText(getCommand())}
                >
                  Copy Command
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
