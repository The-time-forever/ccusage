import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppConfig, CliExecutionResult } from '@shared/types';
import { AVAILABLE_AGENTS } from '@shared/constants';

interface DashboardProps {
  config: AppConfig;
}

export default function Dashboard({ config }: DashboardProps) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [dailyResult, setDailyResult] = useState<CliExecutionResult | null>(null);
  const [cliVersion, setCliVersion] = useState('unknown');
  const [quickAgent, setQuickAgent] = useState(config.defaultAgent || 'codex');

  useEffect(() => {
    const loadDashboard = async () => {
      setLoading(true);
      try {
        const [version, daily] = await Promise.all([
          window.electronAPI.cli.getVersion().catch(() => 'unknown'),
          window.electronAPI.cli.generateReport({
            agent: quickAgent,
            period: 'daily',
            json: true
          }).catch(() => null)
        ]);
        setCliVersion(version);
        setDailyResult(daily);
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, [quickAgent]);

  const parseStats = (result: CliExecutionResult | null) => {
    if (!result?.success || !result.stdout) {
      return { totalCost: '0.00', totalTokens: '0', sessions: '0', duration: '0ms' };
    }
    try {
      const json = JSON.parse(result.stdout);
      const totalCost = json.totals?.cost ?? json.summary?.total_cost ?? '0.00';
      const totalTokens = json.totals?.tokens ?? json.summary?.total_tokens ?? '0';
      const sessions = json.sessions?.length ?? json.summary?.session_count ?? '0';
      const duration = `${result.durationMs}ms`;
      return { totalCost, totalTokens, sessions, duration };
    } catch {
      return { totalCost: '—', totalTokens: '—', sessions: '—', duration: `${result.durationMs}ms` };
    }
  };

  const stats = parseStats(dailyResult);

  return (
    <>
      <div className="content-header">
        <h1>Dashboard</h1>
        <p>Overview of your AI coding agent usage and costs</p>
      </div>
      <div className="content-body">
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Today's Cost</div>
            <div className="stat-value">${stats.totalCost}</div>
            <div className="stat-change positive">Last 24 hours</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Tokens</div>
            <div className="stat-value">{stats.totalTokens.toLocaleString()}</div>
            <div className="stat-change">Processed today</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Sessions</div>
            <div className="stat-value">{stats.sessions}</div>
            <div className="stat-change">Active today</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">CLI Version</div>
            <div className="stat-value" style={{ fontSize: '18px' }}>{cliVersion}</div>
            <div className="stat-change">Binary: {config.defaultAgent || 'codex'}</div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Quick Report</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <select
                className="form-input"
                style={{ width: 'auto', padding: '6px 12px' }}
                value={quickAgent}
                onChange={(e) => setQuickAgent(e.target.value)}
              >
                {AVAILABLE_AGENTS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <button className="btn btn-primary btn-sm" onClick={() => navigate('/reports')}>
                View Full Reports
              </button>
            </div>
          </div>

          <div className="agent-chips">
            {['daily', 'weekly', 'monthly'].map((period) => (
              <button
                key={period}
                className="btn btn-outline btn-sm"
                onClick={() => navigate(`/reports?period=${period}`)}
              >
                {period.charAt(0).toUpperCase() + period.slice(1)} Report
              </button>
            ))}
          </div>

          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
              <div className="spinner" />
            </div>
          ) : dailyResult?.success ? (
            <div>
              <div style={{ marginBottom: '12px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span className="badge badge-success">Success</span>
                <span className="badge badge-info">Duration: {dailyResult.durationMs}ms</span>
              </div>
              <pre className="terminal-output" style={{ maxHeight: '300px' }}>
                {dailyResult.stdout.slice(0, 5000)}
                {dailyResult.stdout.length > 5000 && `\n... (${dailyResult.stdout.length - 5000} more chars, go to Reports for full output)`}
              </pre>
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-state-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h3>No data found</h3>
              <p>
                Ensure the ccusage CLI binary is properly installed and agent data exists on your system.
                Check Settings to configure the binary path.
              </p>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Quick Actions</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <button className="btn btn-secondary" onClick={() => navigate('/reports')}>
              Generate Report
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/agents')}>
              Manage Agents
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/settings')}>
              Configure App
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => window.electronAPI.app.openExternal('https://github.com/ccusage/ccusage#readme')}
            >
              Documentation
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
