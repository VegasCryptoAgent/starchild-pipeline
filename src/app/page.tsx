'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import {
  PipelineJob,
  createEmptyJob,
  GENRES,
  buildSunoPrompt,
  type PhaseStatus,
} from '@/lib/types';
import { PipelineOrchestrator } from '@/lib/pipeline';

/* ═══════════════════════════════════════════════════
   SIDEBAR
   ═══════════════════════════════════════════════════ */

function Sidebar({
  activePage,
  onNavigate,
}: {
  activePage: string;
  onNavigate: (page: string) => void;
}) {
  const orchestrator = new PipelineOrchestrator();
  const isDemo = orchestrator.isUsingMockClients();

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-icon">⚡</div>
        <div className="sidebar-brand-text">
          <h1>STARCHILD</h1>
          <span>Pipeline v1.0</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        <button
          className={activePage === 'pipeline' ? 'active' : ''}
          onClick={() => onNavigate('pipeline')}
        >
          <span className="nav-icon">🎛️</span>
          <span>Pipeline</span>
        </button>
        <button
          className={activePage === 'videolab' ? 'active' : ''}
          onClick={() => onNavigate('videolab')}
        >
          <span className="nav-icon">🎬</span>
          <span>Video Lab</span>
        </button>
        <button
          className={activePage === 'queue' ? 'active' : ''}
          onClick={() => onNavigate('queue')}
        >
          <span className="nav-icon">📁</span>
          <span>Song Queue</span>
        </button>
        <button
          className={activePage === 'settings' ? 'active' : ''}
          onClick={() => onNavigate('settings')}
        >
          <span className="nav-icon">⚙️</span>
          <span>Settings</span>
        </button>
      </nav>

      <div className="sidebar-status">
        <div className="sidebar-status-indicator">
          <div className={`sidebar-status-dot ${isDemo ? 'disconnected' : ''}`} />
          <span>{isDemo ? 'Demo Mode' : 'API Connected'}</span>
        </div>
      </div>
    </aside>
  );
}

/* ═══════════════════════════════════════════════════
   PHASE CARD WRAPPER
   ═══════════════════════════════════════════════════ */

function PhaseCard({
  phase,
  title,
  subtitle,
  status,
  children,
  delay = 0,
}: {
  phase: number;
  title: string;
  subtitle: string;
  status: PhaseStatus;
  children: React.ReactNode;
  delay?: number;
}) {
  const statusLabels: Record<PhaseStatus, string> = {
    idle: '● Idle',
    processing: '◉ Processing',
    complete: '✓ Complete',
    error: '✕ Error',
  };

  return (
    <motion.div
      className="phase-card glass-card"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: delay * 0.1 }}
    >
      <div className="phase-card-header">
        <div className={`phase-badge phase-${phase}`}>P{phase}</div>
        <div className="phase-card-header-text">
          <h3>{title}</h3>
          <span>{subtitle}</span>
        </div>
        <div className={`phase-status ${status}`}>{statusLabels[status]}</div>
      </div>
      {children}
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════
   PIPELINE CONNECTOR
   ═══════════════════════════════════════════════════ */

function PipelineConnector({ active }: { active: boolean }) {
  return (
    <div className="pipeline-connector">
      <div className={`connector-line ${active ? 'active' : ''}`}>
        {active && <div className="connector-dot" />}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   UPLOAD ZONE (Phase 1)
   ═══════════════════════════════════════════════════ */

function UploadZone({
  onFileAccepted,
  uploadedFile,
  onRemove,
}: {
  onFileAccepted: (file: File) => void;
  uploadedFile: File | null;
  onRemove: () => void;
}) {
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        onFileAccepted(acceptedFiles[0]);
      }
    },
    [onFileAccepted]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'audio/mpeg': ['.mp3'],
      'audio/wav': ['.wav'],
      'audio/flac': ['.flac'],
      'audio/aac': ['.aac'],
      'audio/ogg': ['.ogg'],
    },
    maxFiles: 1,
    multiple: false,
  });

  if (uploadedFile) {
    const sizeMB = (uploadedFile.size / (1024 * 1024)).toFixed(1);
    return (
      <motion.div
        className="uploaded-file"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="uploaded-file-icon">🎵</div>
        <div className="uploaded-file-info">
          <h5>{uploadedFile.name}</h5>
          <span>
            {sizeMB} MB • {uploadedFile.type || 'audio'}
          </span>
        </div>
        <button className="uploaded-file-remove" onClick={onRemove} title="Remove">
          ✕
        </button>
      </motion.div>
    );
  }

  return (
    <div
      {...getRootProps()}
      className={`upload-zone ${isDragActive ? 'drag-active' : ''}`}
    >
      <input {...getInputProps()} />
      <div className="upload-zone-icon">🎵</div>
      <h4>{isDragActive ? 'Drop your track here' : 'Drop original track here'}</h4>
      <p>or click to browse files</p>
      <div className="file-types">
        <span className="file-type-badge">MP3</span>
        <span className="file-type-badge">WAV</span>
        <span className="file-type-badge">FLAC</span>
        <span className="file-type-badge">AAC</span>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   GENRE SELECTOR (Phase 2)
   ═══════════════════════════════════════════════════ */

function GenreSelector({
  selected,
  onToggle,
  disabled,
}: {
  selected: string[];
  onToggle: (id: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="genre-grid">
      {GENRES.map((genre) => (
        <motion.div
          key={genre.id}
          className={`genre-chip ${selected.includes(genre.id) ? 'selected' : ''}`}
          onClick={() => !disabled && onToggle(genre.id)}
          whileHover={{ scale: disabled ? 1 : 1.02 }}
          whileTap={{ scale: disabled ? 1 : 0.98 }}
          style={{ opacity: disabled ? 0.5 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}
        >
          <span className="genre-icon">{genre.icon}</span>
          <span>{genre.name}</span>
        </motion.div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   STEM INVENTORY (Phase 3)
   ═══════════════════════════════════════════════════ */

function StemInventory({ stems }: { stems: PipelineJob['phase3']['extractedStems'] }) {
  if (stems.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '24px' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Stems will appear here after Phase 2 tracks are deconstructed
        </p>
      </div>
    );
  }

  // Group stems by genre
  const grouped = stems.reduce((acc, stem) => {
    const genre = stem.genre || 'unknown';
    if (!acc[genre]) acc[genre] = [];
    acc[genre].push(stem);
    return acc;
  }, {} as Record<string, typeof stems>);

  return (
    <div>
      {Object.entries(grouped).map(([genre, genreStems]) => (
        <div key={genre} style={{ marginBottom: '16px' }}>
          <div style={{ marginBottom: '8px' }}>
            <span className={`stem-genre-tag ${genre}`}>{genre}</span>
          </div>
          <div className="stem-grid">
            {genreStems.map((stem) => (
              <motion.div
                key={stem.id}
                className="stem-card"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="stem-card-header">
                  <span className="stem-type">{stem.type}</span>
                  <button className="stem-play-btn">▶</button>
                </div>
                <div className="stem-waveform-placeholder" />
                <span
                  style={{
                    fontSize: '11px',
                    color: 'var(--text-muted)',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                >
                  {stem.name}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   SYNC GRID (Phase 4)
   ═══════════════════════════════════════════════════ */

function SyncGrid({ job }: { job: PipelineJob }) {
  const genres = job.phase2.selectedGenres;
  const bpm = job.phase1.analysis?.bpm || 120;
  const countIn = job.phase4.countInBars;

  return (
    <div>
      <div className="sync-grid-container">
        <div className="sync-grid-header">
          <span>⏱ BPM: {bpm}</span>
          <span>🎵 Key: {job.phase1.analysis?.key || '—'}</span>
          <span>📐 Grid Resolution: 1/4 note</span>
        </div>
        <div className="sync-timeline">
          <div className="sync-track">
            <span className="sync-track-label">Original</span>
            <div className="sync-track-bar original" />
          </div>
          {genres.map((genre) => (
            <div key={genre} className="sync-track">
              <span className="sync-track-label">{genre}</span>
              <div className={`sync-track-bar ${genre}`} />
            </div>
          ))}
        </div>
      </div>

      <div className="countin-config">
        <div className="countin-beats">
          {Array.from({ length: 4 * countIn }, (_, i) => (
            <div key={i} className="countin-beat">
              {(i % 4) + 1}
            </div>
          ))}
        </div>
        <div className="countin-label">
          <span>{countIn} bar</span> count-in silence (Brian&apos;s formula)
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   SONG QUEUE PAGE
   ═══════════════════════════════════════════════════ */

function SongQueuePage({ jobs }: { jobs: PipelineJob[] }) {
  const getPhaseStatus = (job: PipelineJob, phase: number) => {
    const phaseKey = `phase${phase}` as keyof PipelineJob;
    const p = job[phaseKey] as { status: PhaseStatus };
    return p.status;
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <h2>📁 Song Queue</h2>
        <p>Batch pipeline manager — track progress across all songs</p>
      </div>

      {jobs.length === 0 ? (
        <div className="glass-card empty-state">
          <div className="empty-state-icon">📭</div>
          <h4>Queue Empty</h4>
          <p>Upload songs from the Pipeline page to start building your queue</p>
        </div>
      ) : (
        <div className="queue-list">
          {jobs.map((job, idx) => (
            <motion.div
              key={job.id}
              className="queue-item"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <span className="queue-item-number">{String(idx + 1).padStart(2, '0')}</span>
              <div className="queue-item-info">
                <h5>{job.fileName}</h5>
                <span>
                  {job.phase1.analysis
                    ? `${job.phase1.analysis.bpm} BPM • ${job.phase1.analysis.key}`
                    : 'Pending analysis'}
                </span>
              </div>
              <div className="queue-item-phases">
                {[1, 2, 3, 4].map((phase) => {
                  const status = getPhaseStatus(job, phase);
                  return (
                    <div
                      key={phase}
                      className={`queue-phase-dot ${status === 'complete' ? 'complete' : ''} ${status === 'processing' ? 'active' : ''}`}
                    >
                      {phase}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   SETTINGS PAGE
   ═══════════════════════════════════════════════════ */

function SettingsPage() {
  const [lalalKey, setLalalKey] = useState(
    typeof window !== 'undefined' ? localStorage.getItem('starchild_lalal_key') || '' : ''
  );
  const [sunoKey, setSunoKey] = useState(
    typeof window !== 'undefined' ? localStorage.getItem('starchild_suno_key') || '' : ''
  );
  const [driveFolder, setDriveFolder] = useState(
    typeof window !== 'undefined' ? localStorage.getItem('starchild_drive_folder') || '' : ''
  );
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    localStorage.setItem('starchild_lalal_key', lalalKey);
    localStorage.setItem('starchild_suno_key', sunoKey);
    localStorage.setItem('starchild_drive_folder', driveFolder);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <h2>⚙️ Settings</h2>
        <p>Configure API keys and pipeline preferences</p>
      </div>

      <motion.div
        className="glass-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ maxWidth: '640px' }}
      >
        <div className="settings-section">
          <h3>🔑 API Keys</h3>

          <div className="form-group">
            <label className="form-label">LALAL.AI License Key</label>
            <input
              className="form-input"
              type="password"
              placeholder="Enter your LALAL.AI license key..."
              value={lalalKey}
              onChange={(e) => setLalalKey(e.target.value)}
            />
            <p className="form-hint">
              Used for stem separation (Phases 1 & 3). Get one at{' '}
              <a href="https://www.lalal.ai" target="_blank" rel="noopener" style={{ color: 'var(--cyan)' }}>
                lalal.ai
              </a>
            </p>
          </div>

          <div className="form-group">
            <label className="form-label">Suno API Key</label>
            <input
              className="form-input"
              type="password"
              placeholder="Enter your Suno API key..."
              value={sunoKey}
              onChange={(e) => setSunoKey(e.target.value)}
            />
            <p className="form-hint">
              Used for AI music generation (Phase 2). Works with third-party API providers.
            </p>
          </div>
        </div>

        <div className="settings-section">
          <h3>📂 Google Drive Automation</h3>

          <div className="form-group">
            <label className="form-label">Google Drive Folder ID</label>
            <input
              className="form-input"
              placeholder="Enter Google Drive folder ID..."
              value={driveFolder}
              onChange={(e) => setDriveFolder(e.target.value)}
            />
            <p className="form-hint">
              Optional. Drop MP3s into this folder to auto-trigger the pipeline.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button className="btn btn-primary" onClick={handleSave}>
            💾 Save Settings
          </button>
          <AnimatePresence>
            {saved && (
              <motion.span
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                style={{ color: 'var(--emerald)', fontSize: '14px', fontWeight: 600 }}
              >
                ✓ Saved!
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MAIN PIPELINE PAGE
   ═══════════════════════════════════════════════════ */

function PipelinePage() {
  const [job, setJob] = useState<PipelineJob | null>(null);
  const [selectedGenres, setSelectedGenres] = useState<string[]>(['country', 'edm', 'rap']);
  const [isRunning, setIsRunning] = useState(false);
  const [logMessages, setLogMessages] = useState<string[]>([]);

  const handleFileUpload = (file: File) => {
    const newJob = createEmptyJob(file.name, file);
    setJob(newJob);
    setLogMessages([`📂 Loaded: ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)`]);
  };

  const handleRemoveFile = () => {
    setJob(null);
    setLogMessages([]);
  };

  const toggleGenre = (id: string) => {
    setSelectedGenres((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]
    );
  };

  const runPipeline = async () => {
    if (!job) return;
    setIsRunning(true);
    setLogMessages((prev) => [...prev, '🚀 Pipeline started...']);

    const orchestrator = new PipelineOrchestrator();

    orchestrator.on((event) => {
      if (event.message) {
        setLogMessages((prev) => [...prev, event.message!]);
      }

      if (event.type === 'phase_progress' && event.progress !== undefined) {
        const progress = event.progress;
        setJob((prev) => {
          if (!prev) return prev;
          const updated = { ...prev };
          const phaseKey = `phase${event.phase}` as 'phase1' | 'phase2' | 'phase3' | 'phase4';
          (updated[phaseKey] as { progress: number }).progress = progress;
          return updated;
        });
      }

      if (event.type === 'phase_start') {
        setJob((prev) => {
          if (!prev) return prev;
          const updated = { ...prev };
          const phaseKey = `phase${event.phase}` as 'phase1' | 'phase2' | 'phase3' | 'phase4';
          (updated[phaseKey] as { status: PhaseStatus }).status = 'processing';
          return updated;
        });
      }

      if (event.type === 'phase_complete') {
        setJob((prev) => {
          if (!prev) return prev;
          const updated = { ...prev };
          const phaseKey = `phase${event.phase}` as 'phase1' | 'phase2' | 'phase3' | 'phase4';
          (updated[phaseKey] as { status: PhaseStatus }).status = 'complete';
          return updated;
        });
      }
    });

    const result = await orchestrator.run(job, selectedGenres);
    setJob(result);
    setIsRunning(false);
    setLogMessages((prev) => [...prev, '✅ Pipeline complete — stems ready for Ableton!']);
  };

  const canRun = job && selectedGenres.length > 0 && !isRunning;
  const analysis = job?.phase1.analysis;

  return (
    <div className="page-container">
      <div className="page-header">
        <motion.h2
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          🎛️ Starchild Pipeline
        </motion.h2>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 }}
        >
          Orchestrated AI music production — analyze, generate, deconstruct, sync
        </motion.p>
      </div>

      <div className="pipeline-grid">
        {/* ═══ PHASE 1: Blueprint Layer ═══ */}
        <div className="pipeline-step">
          <PhaseCard
            phase={1}
            title="Blueprint Layer"
            subtitle="Analyze & Isolate"
            status={job?.phase1.status || 'idle'}
            delay={0}
          >
            <UploadZone
              onFileAccepted={handleFileUpload}
              uploadedFile={job?.originalFile || null}
              onRemove={handleRemoveFile}
            />

            {job?.phase1.status === 'processing' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{ marginTop: '16px' }}
              >
                <div className="progress-bar">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${job.phase1.progress}%` }}
                  />
                </div>
                <p
                  style={{
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                    marginTop: '8px',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                >
                  Separating stems... {job.phase1.progress}%
                </p>
              </motion.div>
            )}

            {analysis && (
              <motion.div
                className="analysis-grid"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="analysis-stat">
                  <div className="analysis-stat-label">BPM</div>
                  <div className="analysis-stat-value">{analysis.bpm}</div>
                </div>
                <div className="analysis-stat">
                  <div className="analysis-stat-label">Key</div>
                  <div className="analysis-stat-value violet">{analysis.key}</div>
                </div>
                <div className="analysis-stat">
                  <div className="analysis-stat-label">Duration</div>
                  <div className="analysis-stat-value emerald">{analysis.duration}</div>
                </div>
              </motion.div>
            )}
          </PhaseCard>
        </div>

        <PipelineConnector active={job?.phase1.status === 'complete'} />

        {/* ═══ PHASE 2: Generation Layer ═══ */}
        <div className="pipeline-step">
          <PhaseCard
            phase={2}
            title="Generation Layer"
            subtitle="Style Transfer via Suno AI"
            status={job?.phase2.status || 'idle'}
            delay={1}
          >
            <GenreSelector
              selected={selectedGenres}
              onToggle={toggleGenre}
              disabled={isRunning}
            />

            {analysis && selectedGenres.length > 0 && (
              <div className="prompt-preview">
                <p style={{ marginBottom: '8px', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Suno Prompts Preview
                </p>
                {selectedGenres.map((gId) => {
                  const genre = GENRES.find((g) => g.id === gId);
                  if (!genre) return null;
                  return (
                    <p key={gId} style={{ marginBottom: '4px' }}>
                      <span className="keyword">{genre.icon} {genre.name}:</span>{' '}
                      &ldquo;<span className="value">{buildSunoPrompt(genre, analysis.bpm, analysis.key)}</span>&rdquo;
                    </p>
                  );
                })}
              </div>
            )}

            {job?.phase2.status === 'processing' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginTop: '16px' }}>
                <div className="progress-bar">
                  <div className="progress-bar-fill" style={{ width: `${job.phase2.progress}%` }} />
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px', fontFamily: 'JetBrains Mono, monospace' }}>
                  Generating {selectedGenres.length} genre tracks... {job.phase2.progress}%
                </p>
              </motion.div>
            )}
          </PhaseCard>
        </div>

        <PipelineConnector active={job?.phase2.status === 'complete'} />

        {/* ═══ PHASE 3: Deconstruction Layer ═══ */}
        <div className="pipeline-step">
          <PhaseCard
            phase={3}
            title="Deconstruction Layer"
            subtitle="Stem Extraction"
            status={job?.phase3.status || 'idle'}
            delay={2}
          >
            <StemInventory stems={job?.phase3.extractedStems || []} />

            {job?.phase3.status === 'processing' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginTop: '16px' }}>
                <div className="progress-bar">
                  <div className="progress-bar-fill" style={{ width: `${job.phase3.progress}%` }} />
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px', fontFamily: 'JetBrains Mono, monospace' }}>
                  Extracting instrument stems... {job.phase3.progress}%
                </p>
              </motion.div>
            )}
          </PhaseCard>
        </div>

        <PipelineConnector active={job?.phase3.status === 'complete'} />

        {/* ═══ PHASE 4: Synchronization Layer ═══ */}
        <div className="pipeline-step">
          <PhaseCard
            phase={4}
            title="Synchronization Layer"
            subtitle="Grid Lock & Export"
            status={job?.phase4.status || 'idle'}
            delay={3}
          >
            {job?.phase4.syncReady ? (
              <SyncGrid job={job} />
            ) : (
              <div className="empty-state" style={{ padding: '24px' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                  Sync grid will activate after stems are extracted. Drag exported stems into Ableton for warp-locking.
                </p>
              </div>
            )}

            {job?.phase4.syncReady && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{ marginTop: '16px', display: 'flex', gap: '12px' }}
              >
                <button className="btn btn-primary">
                  📦 Export All Stems (BPM-Tagged)
                </button>
                <button className="btn btn-secondary">
                  📋 Copy Ableton Template
                </button>
              </motion.div>
            )}
          </PhaseCard>
        </div>
      </div>

      {/* ═══ RUN PIPELINE BUTTON ═══ */}
      <div className="run-pipeline-section">
        <motion.button
          className="btn-run-pipeline"
          disabled={!canRun}
          onClick={runPipeline}
          whileHover={{ scale: canRun ? 1.02 : 1 }}
          whileTap={{ scale: canRun ? 0.98 : 1 }}
        >
          {isRunning ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span className="spinner" /> Running Pipeline...
            </span>
          ) : (
            '⚡ Run Pipeline'
          )}
        </motion.button>
      </div>

      {/* ═══ LOG OUTPUT ═══ */}
      {logMessages.length > 0 && (
        <motion.div
          className="glass-card"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{ marginTop: '8px' }}
        >
          <h4
            style={{
              fontSize: '13px',
              fontFamily: 'JetBrains Mono, monospace',
              color: 'var(--text-muted)',
              marginBottom: '12px',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Pipeline Log
          </h4>
          <div
            style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '12px',
              lineHeight: '1.8',
              color: 'var(--text-secondary)',
              maxHeight: '200px',
              overflowY: 'auto',
            }}
          >
            {logMessages.map((msg, i) => (
              <div key={i}>{msg}</div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   VIDEO LAB PAGE
   ═══════════════════════════════════════════════════ */

const DICE_ROLL_MODIFIERS = [
  'in neon cyberpunk rain',
  'in dark academia moonlight',
  'in Y2K chrome aesthetic',
  'in vaporwave sunset haze',
  'in ethereal bioluminescent glow',
  'in retro VHS glitch style',
  'in holographic aurora shimmer',
  'in noir cinematic shadows',
  'in dreamy pastel cloudscape',
  'in brutalist concrete jungle',
  'in solarpunk garden utopia',
  'in underwater neon coral',
  'in celestial starfield nebula',
  'in street art mural style',
  'in crystalline ice palace',
];

type VideoPhaseStatus = 'idle' | 'processing' | 'complete';

interface VideoPhase {
  label: string;
  icon: string;
  status: VideoPhaseStatus;
}

function VideoLabPage() {
  const [artistImage, setArtistImage] = useState<string | null>(null);
  const [artistFileName, setArtistFileName] = useState('');
  const [basePrompt, setBasePrompt] = useState('');
  const [modifierMode, setModifierMode] = useState<'fan' | 'dice'>('fan');
  const [fanModifier, setFanModifier] = useState('');
  const [diceResult, setDiceResult] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [logMessages, setLogMessages] = useState<{ time: string; msg: string }[]>([]);
  const [phases, setPhases] = useState<VideoPhase[]>([
    { label: 'Prompt', icon: '📝', status: 'idle' },
    { label: 'Video Gen', icon: '🎬', status: 'idle' },
    { label: 'Lip Sync', icon: '👄', status: 'idle' },
    { label: 'FFmpeg', icon: '🎞️', status: 'idle' },
  ]);

  const now = () => new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const addLog = (msg: string) => {
    setLogMessages(prev => [...prev, { time: now(), msg }]);
  };

  const rollDice = () => {
    const mod = DICE_ROLL_MODIFIERS[Math.floor(Math.random() * DICE_ROLL_MODIFIERS.length)];
    setDiceResult(mod);
  };

  // Initialize dice on mount if dice mode
  const handleDiceMode = () => {
    setModifierMode('dice');
    if (!diceResult) rollDice();
  };

  const handleImageUpload = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      setArtistFileName(file.name);
      const reader = new FileReader();
      reader.onload = (e) => {
        setArtistImage(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleAudioUpload = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setAudioFile(acceptedFiles[0]);
    }
  }, []);

  const imageDropzone = useDropzone({
    onDrop: handleImageUpload,
    accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp'] },
    maxFiles: 1,
    multiple: false,
  });

  const audioDropzone = useDropzone({
    onDrop: handleAudioUpload,
    accept: { 'audio/*': ['.mp3', '.wav', '.aac'] },
    maxFiles: 1,
    multiple: false,
  });

  const currentModifier = modifierMode === 'fan' ? fanModifier : diceResult;
  const masterPrompt = basePrompt && currentModifier
    ? `${basePrompt}, ${currentModifier}. Cinematic quality, smooth motion, 9:16 vertical composition, professional lighting, hyper-detailed.`
    : '';

  const canGenerate = artistImage && basePrompt && currentModifier && audioFile && !isGenerating;

  const updatePhase = (index: number, status: VideoPhaseStatus) => {
    setPhases(prev => prev.map((p, i) => i === index ? { ...p, status } : p));
  };

  const runMockPipeline = async () => {
    setIsGenerating(true);
    setIsComplete(false);
    setLogMessages([]);
    setPhases([
      { label: 'Prompt', icon: '📝', status: 'idle' },
      { label: 'Video Gen', icon: '🎬', status: 'idle' },
      { label: 'Lip Sync', icon: '👄', status: 'idle' },
      { label: 'FFmpeg', icon: '🎞️', status: 'idle' },
    ]);

    // Phase 1: Prompt Construction
    addLog('🚀 Pipeline started — MOCK MODE');
    await new Promise(r => setTimeout(r, 500));
    updatePhase(0, 'processing');
    addLog('⏳ [Prompt Construction] Starting...');
    await new Promise(r => setTimeout(r, 800));
    addLog(`📝 Master Prompt: "${masterPrompt}"`);
    updatePhase(0, 'complete');
    addLog('✅ [Prompt Construction] Completed');

    // Phase 2: Video Generation
    await new Promise(r => setTimeout(r, 400));
    updatePhase(1, 'processing');
    addLog('⏳ [Video Generation] Starting...');
    addLog('🎬 [Video Gen] MOCK MODE — using dummy video');
    await new Promise(r => setTimeout(r, 2000));
    updatePhase(1, 'complete');
    addLog('✅ [Video Generation] Completed');

    // Phase 3: Lip Sync
    await new Promise(r => setTimeout(r, 400));
    updatePhase(2, 'processing');
    addLog('⏳ [Lip-Sync] Starting...');
    addLog('👄 [Lip-Sync] MOCK MODE — passing through video unchanged');
    await new Promise(r => setTimeout(r, 1500));
    updatePhase(2, 'complete');
    addLog('✅ [Lip-Sync] Completed');

    // Phase 4: FFmpeg Post-Processing
    await new Promise(r => setTimeout(r, 400));
    updatePhase(3, 'processing');
    addLog('⏳ [Post-Processing] Starting...');
    addLog('🎞️  [Post-Processing] Running FFmpeg pipeline...');
    await new Promise(r => setTimeout(r, 2500));
    addLog('✅ Final video exported: final_social_ready.mp4 (0.1 MB)');
    updatePhase(3, 'complete');
    addLog('✅ [Post-Processing] Completed');

    await new Promise(r => setTimeout(r, 300));
    addLog('🎉 Pipeline complete — video is social-ready!');
    setIsComplete(true);
    setIsGenerating(false);
  };

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <motion.h2 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            🎬 Video Lab
          </motion.h2>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            Generate lip-synced, watermarked 9:16 social videos from artist inputs
          </motion.p>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
          <div className="mock-badge">
            <span className="mock-dot" />
            Mock Mode
          </div>
        </motion.div>
      </div>

      <div className="videolab-layout">
        {/* ═══ LEFT: Inputs ═══ */}
        <div className="videolab-inputs">
          {/* Artist Image */}
          <motion.div
            className="videolab-section"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <div className="videolab-section-header">
              <div className="videolab-section-icon cyan">🖼️</div>
              <div>
                <h3>Artist Image</h3>
                <span>Upload a photo of the artist (9:16 portrait recommended)</span>
              </div>
            </div>

            {artistImage ? (
              <div className="videolab-image-preview">
                <img src={artistImage} alt="Artist" />
                <button className="remove-btn" onClick={() => { setArtistImage(null); setArtistFileName(''); }}>✕</button>
              </div>
            ) : (
              <div
                {...imageDropzone.getRootProps()}
                className={`upload-zone ${imageDropzone.isDragActive ? 'drag-active' : ''}`}
                style={{ padding: '28px' }}
              >
                <input {...imageDropzone.getInputProps()} />
                <div className="upload-zone-icon">🖼️</div>
                <h4>{imageDropzone.isDragActive ? 'Drop image here' : 'Drop artist image here'}</h4>
                <p>or click to browse</p>
                <div className="file-types">
                  <span className="file-type-badge">PNG</span>
                  <span className="file-type-badge">JPG</span>
                  <span className="file-type-badge">WEBP</span>
                </div>
              </div>
            )}
          </motion.div>

          {/* Base Prompt */}
          <motion.div
            className="videolab-section"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <div className="videolab-section-header">
              <div className="videolab-section-icon violet">✍️</div>
              <div>
                <h3>Base Prompt</h3>
                <span>Describe the scene for the AI video generation</span>
              </div>
            </div>
            <textarea
              className="videolab-textarea"
              placeholder="e.g. A character walking down the Las Vegas Strip at golden hour..."
              value={basePrompt}
              onChange={(e) => setBasePrompt(e.target.value)}
              disabled={isGenerating}
            />
          </motion.div>

          {/* Style Modifier */}
          <motion.div
            className="videolab-section"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <div className="videolab-section-header">
              <div className="videolab-section-icon amber">🎨</div>
              <div>
                <h3>Style Modifier</h3>
                <span>Fan input or roll the dice for a random aesthetic</span>
              </div>
            </div>

            <div className="modifier-toggle">
              <button
                className={modifierMode === 'fan' ? 'active' : ''}
                onClick={() => setModifierMode('fan')}
              >
                ✍️ Fan Input
              </button>
              <button
                className={modifierMode === 'dice' ? 'active' : ''}
                onClick={handleDiceMode}
              >
                🎲 Dice Roll
              </button>
            </div>

            {modifierMode === 'fan' ? (
              <input
                className="form-input"
                style={{ marginTop: '12px' }}
                placeholder="e.g. in a cyberpunk anime style"
                value={fanModifier}
                onChange={(e) => setFanModifier(e.target.value)}
                disabled={isGenerating}
              />
            ) : (
              <div className="dice-roll-display">
                <div className="dice-icon">🎲</div>
                <div className="dice-text">
                  <span>Random Modifier</span>
                  <p>{diceResult || 'Click Re-Roll to generate'}</p>
                </div>
                <button onClick={rollDice} disabled={isGenerating}>Re-Roll</button>
              </div>
            )}
          </motion.div>

          {/* Audio Hook */}
          <motion.div
            className="videolab-section"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <div className="videolab-section-header">
              <div className="videolab-section-icon emerald">🎵</div>
              <div>
                <h3>Audio Hook</h3>
                <span>Upload a 15-second audio clip for lip-sync</span>
              </div>
            </div>

            {audioFile ? (
              <motion.div
                className="uploaded-file"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <div className="uploaded-file-icon">🎵</div>
                <div className="uploaded-file-info">
                  <h5>{audioFile.name}</h5>
                  <span>{(audioFile.size / (1024 * 1024)).toFixed(1)} MB • audio</span>
                </div>
                <button className="uploaded-file-remove" onClick={() => setAudioFile(null)}>✕</button>
              </motion.div>
            ) : (
              <div
                {...audioDropzone.getRootProps()}
                className={`upload-zone ${audioDropzone.isDragActive ? 'drag-active' : ''}`}
                style={{ padding: '28px' }}
              >
                <input {...audioDropzone.getInputProps()} />
                <div className="upload-zone-icon">🎵</div>
                <h4>{audioDropzone.isDragActive ? 'Drop audio here' : 'Drop 15s audio hook here'}</h4>
                <p>or click to browse</p>
                <div className="file-types">
                  <span className="file-type-badge">MP3</span>
                  <span className="file-type-badge">WAV</span>
                  <span className="file-type-badge">AAC</span>
                </div>
              </div>
            )}
          </motion.div>

          {/* Master Prompt Preview */}
          {masterPrompt && (
            <motion.div
              className="master-prompt-preview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="label">Master Prompt Preview</div>
              <div className="prompt-text">&ldquo;{masterPrompt}&rdquo;</div>
            </motion.div>
          )}

          {/* Generate Button */}
          <div className="run-pipeline-section">
            <motion.button
              className="btn-run-pipeline"
              disabled={!canGenerate}
              onClick={runMockPipeline}
              whileHover={{ scale: canGenerate ? 1.02 : 1 }}
              whileTap={{ scale: canGenerate ? 0.98 : 1 }}
            >
              {isGenerating ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="spinner" /> Generating Video...
                </span>
              ) : (
                '🎬 Generate Video'
              )}
            </motion.button>
          </div>
        </div>

        {/* ═══ RIGHT: Preview ═══ */}
        <div className="videolab-preview-col">
          <motion.div
            className="videolab-section"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <div className="videolab-section-header">
              <div className="videolab-section-icon cyan">📱</div>
              <div>
                <h3>Video Preview</h3>
                <span>1080 × 1920 • 9:16 vertical</span>
              </div>
            </div>

            {/* Phone Frame */}
            <div className={`phone-frame ${isGenerating ? 'generating' : ''}`}>
              <div className="phone-frame-content">
                {artistImage && !isComplete ? (
                  <img
                    src={artistImage}
                    alt="Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0, opacity: isGenerating ? 0.5 : 0.7 }}
                  />
                ) : null}
                {isComplete ? (
                  <>
                    {artistImage && (
                      <img
                        src={artistImage}
                        alt="Generated"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0 }}
                      />
                    )}
                    <div style={{ position: 'absolute', bottom: 16, right: 16, fontSize: '11px', color: 'rgba(255,255,255,0.6)', fontFamily: 'JetBrains Mono, monospace', background: 'rgba(0,0,0,0.5)', padding: '4px 8px', borderRadius: '4px' }}>
                      STARCHILD ★
                    </div>
                  </>
                ) : !artistImage ? (
                  <>
                    <div className="preview-placeholder-icon">📱</div>
                    <div className="preview-placeholder-text">
                      Upload an artist image to see the preview
                    </div>
                  </>
                ) : null}
                {isGenerating && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'rgba(0,0,0,0.6)',
                      zIndex: 5,
                    }}
                  >
                    <span className="spinner" style={{ width: '32px', height: '32px', borderWidth: '3px', marginBottom: '12px' }} />
                    <span style={{ fontSize: '12px', color: 'white', fontFamily: 'JetBrains Mono, monospace' }}>Generating...</span>
                  </motion.div>
                )}
              </div>
            </div>

            {/* Phase Tracker */}
            <div className="phase-tracker">
              {phases.map((phase, i) => (
                <>
                  <div key={phase.label} className="phase-tracker-step">
                    <div className={`phase-tracker-dot ${phase.status}`}>
                      {phase.status === 'complete' ? '✓' : phase.icon}
                    </div>
                    <span className={`phase-tracker-label ${phase.status === 'processing' ? 'active' : ''} ${phase.status === 'complete' ? 'complete' : ''}`}>
                      {phase.label}
                    </span>
                  </div>
                  {i < phases.length - 1 && (
                    <div
                      key={`conn-${i}`}
                      className={`phase-tracker-connector ${phases[i].status === 'complete' && phases[i + 1].status !== 'idle' ? 'active' : ''
                        } ${phases[i].status === 'complete' && phases[i + 1].status === 'complete' ? 'complete' : ''}`}
                    />
                  )}
                </>
              ))}
            </div>

            {/* Log Console */}
            {logMessages.length > 0 && (
              <motion.div
                className="videolab-console"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="videolab-console-header">
                  <span>Pipeline Log</span>
                  <div className="videolab-console-dots">
                    <span /><span /><span />
                  </div>
                </div>
                <div className="videolab-console-body">
                  {logMessages.map((log, i) => (
                    <div key={i} className="log-line">
                      <span className="log-time">{log.time}</span>
                      <span>{log.msg}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Result Card */}
            {isComplete && (
              <motion.div
                className="videolab-result"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="videolab-result-header">
                  <div className="result-icon">✅</div>
                  <div>
                    <h4>Video Ready</h4>
                    <span>final_social_ready.mp4</span>
                  </div>
                </div>
                <div className="videolab-specs">
                  <div className="videolab-spec">
                    <div className="videolab-spec-label">Resolution</div>
                    <div className="videolab-spec-value">1080×1920</div>
                  </div>
                  <div className="videolab-spec">
                    <div className="videolab-spec-label">Duration</div>
                    <div className="videolab-spec-value">15.0s</div>
                  </div>
                  <div className="videolab-spec">
                    <div className="videolab-spec-label">Video</div>
                    <div className="videolab-spec-value">H.264</div>
                  </div>
                  <div className="videolab-spec">
                    <div className="videolab-spec-label">Audio</div>
                    <div className="videolab-spec-value">AAC</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button className="btn btn-primary">📥 Download Video</button>
                  <button className="btn btn-secondary">📋 Copy Specs</button>
                </div>
              </motion.div>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   APP (Root)
   ═══════════════════════════════════════════════════ */

export default function App() {
  const [activePage, setActivePage] = useState('pipeline');
  const [jobs] = useState<PipelineJob[]>([]);

  return (
    <div className="app-layout">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <main className="main-content">
        <AnimatePresence mode="wait">
          {activePage === 'pipeline' && (
            <motion.div
              key="pipeline"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <PipelinePage />
            </motion.div>
          )}
          {activePage === 'queue' && (
            <motion.div
              key="queue"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <SongQueuePage jobs={jobs} />
            </motion.div>
          )}
          {activePage === 'videolab' && (
            <motion.div
              key="videolab"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <VideoLabPage />
            </motion.div>
          )}
          {activePage === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <SettingsPage />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
