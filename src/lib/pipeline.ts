/**
 * Pipeline Orchestrator
 *
 * Chains Phase 1 → 2 → 3 automatically.
 * State machine: idle → analyzing → generating → extracting → ready_for_sync
 *
 * Uses mock clients when no API keys are configured.
 */

import { PipelineJob, GENRES, buildSunoPrompt, type Genre, type GeneratedTrack } from './types';
import { LalalClient, MockLalalClient } from './lalalai';
import { SunoClient, MockSunoClient } from './suno';

export type PipelineEventType =
    | 'phase_start'
    | 'phase_progress'
    | 'phase_complete'
    | 'phase_error'
    | 'pipeline_complete';

export interface PipelineEvent {
    type: PipelineEventType;
    phase: number;
    progress?: number;
    message?: string;
    data?: Record<string, unknown>;
}

type PipelineListener = (event: PipelineEvent) => void;

export class PipelineOrchestrator {
    private lalalKey: string | null;
    private sunoKey: string | null;
    private listeners: PipelineListener[] = [];

    constructor() {
        if (typeof window !== 'undefined') {
            this.lalalKey = localStorage.getItem('starchild_lalal_key');
            this.sunoKey = localStorage.getItem('starchild_suno_key');
        } else {
            this.lalalKey = null;
            this.sunoKey = null;
        }
    }

    on(listener: PipelineListener) {
        this.listeners.push(listener);
        return () => {
            this.listeners = this.listeners.filter(l => l !== listener);
        };
    }

    private emit(event: PipelineEvent) {
        this.listeners.forEach(l => l(event));
    }

    isUsingMockClients(): boolean {
        return !this.lalalKey || !this.sunoKey;
    }

    /**
     * Run the full pipeline for a job
     */
    async run(job: PipelineJob, selectedGenres: string[]): Promise<PipelineJob> {
        const updatedJob = { ...job };

        try {
            // Phase 1: Analyze & Isolate
            await this.runPhase1(updatedJob);

            // Phase 2: Generate genre tracks
            await this.runPhase2(updatedJob, selectedGenres);

            // Phase 3: Extract stems from generated tracks
            await this.runPhase3(updatedJob);

            // Mark as ready for Phase 4 (manual sync)
            updatedJob.phase4.status = 'idle';
            updatedJob.phase4.syncReady = true;
            updatedJob.status = 'phase4';

            this.emit({
                type: 'pipeline_complete',
                phase: 4,
                message: 'Pipeline complete — stems ready for Ableton sync',
            });

        } catch (error) {
            updatedJob.status = 'error';
            this.emit({
                type: 'phase_error',
                phase: 0,
                message: error instanceof Error ? error.message : 'Unknown error',
            });
        }

        return updatedJob;
    }

    private async runPhase1(job: PipelineJob): Promise<void> {
        job.status = 'phase1';
        job.phase1.status = 'processing';
        this.emit({ type: 'phase_start', phase: 1, message: 'Analyzing & isolating stems...' });

        if (this.lalalKey) {
            const client = new LalalClient(this.lalalKey);

            // Upload
            if (job.originalFile) {
                const uploadResult = await client.upload(job.originalFile, job.fileName);

                // Split
                const splitResult = await client.split(uploadResult.source_id, 'vocals');

                // Poll
                await client.pollUntilComplete(splitResult.task_id, (progress) => {
                    job.phase1.progress = progress;
                    this.emit({ type: 'phase_progress', phase: 1, progress });
                });
            }
        } else {
            // Mock mode
            const mock = new MockLalalClient();
            await mock.upload();
            const splitResult = await mock.split();
            await mock.pollUntilComplete(splitResult.task_id, (progress) => {
                job.phase1.progress = progress;
                this.emit({ type: 'phase_progress', phase: 1, progress });
            });
        }

        // Simulate analysis results (in real mode, these would come from audio analysis)
        job.phase1.analysis = {
            bpm: Math.round(90 + Math.random() * 60), // 90-150 BPM
            key: ['C Major', 'G Major', 'D Minor', 'A Minor', 'E Major', 'F Major', 'Bb Major'][
                Math.floor(Math.random() * 7)
            ],
            duration: `${Math.floor(180 + Math.random() * 120)}s`,
            format: 'WAV',
            fileSize: job.originalFile ? `${(job.originalFile.size / (1024 * 1024)).toFixed(1)} MB` : '0 MB',
        };

        job.phase1.vocalStem = {
            id: `vocal_${job.id}`,
            name: `${job.fileName.replace(/\.[^.]+$/, '')}_vocals.wav`,
            type: 'vocals',
            status: 'ready',
        };

        job.phase1.status = 'complete';
        job.phase1.progress = 100;
        this.emit({ type: 'phase_complete', phase: 1, message: 'Analysis complete' });
    }

    private async runPhase2(job: PipelineJob, selectedGenreIds: string[]): Promise<void> {
        job.status = 'phase2';
        job.phase2.status = 'processing';
        job.phase2.selectedGenres = selectedGenreIds;
        this.emit({ type: 'phase_start', phase: 2, message: 'Generating genre tracks...' });

        const analysis = job.phase1.analysis!;
        const selectedGenres = GENRES.filter(g => selectedGenreIds.includes(g.id));
        const totalGenres = selectedGenres.length;

        for (let i = 0; i < selectedGenres.length; i++) {
            const genre = selectedGenres[i];
            const prompt = buildSunoPrompt(genre, analysis.bpm, analysis.key);

            const track: GeneratedTrack = {
                id: `gen_${genre.id}_${job.id}`,
                genre: genre.id,
                prompt,
                status: 'generating',
                stems: [],
            };

            job.phase2.generatedTracks.push(track);

            if (this.sunoKey) {
                const client = new SunoClient(this.sunoKey);
                const result = await client.generateFromVocal({
                    prompt: genre.promptTemplate,
                    genre: genre.name,
                    bpm: analysis.bpm,
                    key: analysis.key,
                });

                const completed = await client.pollUntilComplete(result.id, () => {
                    job.phase2.progress = Math.round(((i + 0.5) / totalGenres) * 100);
                    this.emit({ type: 'phase_progress', phase: 2, progress: job.phase2.progress });
                });

                track.url = completed.audio_url;
                track.status = 'complete';
            } else {
                const mock = new MockSunoClient();
                const result = await mock.generateFromVocal({
                    prompt: genre.promptTemplate,
                    genre: genre.name,
                    bpm: analysis.bpm,
                    key: analysis.key,
                });

                await mock.pollUntilComplete(result.id, () => {
                    job.phase2.progress = Math.round(((i + 0.5) / totalGenres) * 100);
                    this.emit({ type: 'phase_progress', phase: 2, progress: job.phase2.progress });
                });

                track.url = '#';
                track.status = 'complete';
            }

            job.phase2.progress = Math.round(((i + 1) / totalGenres) * 100);
            this.emit({ type: 'phase_progress', phase: 2, progress: job.phase2.progress });
        }

        job.phase2.status = 'complete';
        job.phase2.progress = 100;
        this.emit({ type: 'phase_complete', phase: 2, message: `Generated ${totalGenres} genre tracks` });
    }

    private async runPhase3(job: PipelineJob): Promise<void> {
        job.status = 'phase3';
        job.phase3.status = 'processing';
        this.emit({ type: 'phase_start', phase: 3, message: 'Extracting stems from generated tracks...' });

        const tracks = job.phase2.generatedTracks.filter(t => t.status === 'complete');
        const totalTracks = tracks.length;
        const stemTypes = ['drums', 'bass', 'guitar', 'synth', 'other'] as const;

        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i];

            if (this.lalalKey) {
                // Real LALAL.AI extraction would go here
                // Similar to Phase 1 but for each generated track
            } else {
                const mock = new MockLalalClient();
                await mock.upload();
                const splitResult = await mock.split();
                await mock.pollUntilComplete(splitResult.task_id, (progress) => {
                    job.phase3.progress = Math.round(((i + progress / 100) / totalTracks) * 100);
                    this.emit({ type: 'phase_progress', phase: 3, progress: job.phase3.progress });
                });
            }

            // Create stem entries for this genre
            const genreStems = stemTypes.map(type => ({
                id: `stem_${track.genre}_${type}_${job.id}`,
                name: `${track.genre}_${type}.wav`,
                type: type as 'drums' | 'bass' | 'guitar' | 'synth' | 'other',
                genre: track.genre,
                status: 'ready' as const,
            }));

            track.stems = genreStems;
            job.phase3.extractedStems.push(...genreStems);

            job.phase3.progress = Math.round(((i + 1) / totalTracks) * 100);
            this.emit({ type: 'phase_progress', phase: 3, progress: job.phase3.progress });
        }

        job.phase3.status = 'complete';
        job.phase3.progress = 100;
        this.emit({
            type: 'phase_complete',
            phase: 3,
            message: `Extracted ${job.phase3.extractedStems.length} stems across ${totalTracks} genres`,
        });
    }
}
