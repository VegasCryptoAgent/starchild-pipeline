// Pipeline state types
export type PhaseStatus = 'idle' | 'processing' | 'complete' | 'error';

export interface AnalysisResult {
    bpm: number;
    key: string;
    duration: string;
    format: string;
    fileSize: string;
}

export interface StemFile {
    id: string;
    name: string;
    type: 'vocals' | 'drums' | 'bass' | 'guitar' | 'synth' | 'other' | 'instrumental';
    genre?: string;
    url?: string;
    status: 'pending' | 'ready' | 'error';
}

export interface GeneratedTrack {
    id: string;
    genre: string;
    prompt: string;
    url?: string;
    status: 'queued' | 'generating' | 'complete' | 'error';
    stems?: StemFile[];
}

export interface PipelineJob {
    id: string;
    fileName: string;
    originalFile?: File;
    status: 'idle' | 'phase1' | 'phase2' | 'phase3' | 'phase4' | 'complete' | 'error';
    phase1: {
        status: PhaseStatus;
        analysis?: AnalysisResult;
        vocalStem?: StemFile;
        progress: number;
    };
    phase2: {
        status: PhaseStatus;
        selectedGenres: string[];
        generatedTracks: GeneratedTrack[];
        progress: number;
    };
    phase3: {
        status: PhaseStatus;
        extractedStems: StemFile[];
        progress: number;
    };
    phase4: {
        status: PhaseStatus;
        syncReady: boolean;
        countInBars: number;
        progress: number;
    };
    createdAt: Date;
}

export interface Genre {
    id: string;
    name: string;
    icon: string;
    promptTemplate: string;
    color: string;
}

export const GENRES: Genre[] = [
    {
        id: 'country',
        name: 'Country',
        icon: '🤠',
        promptTemplate: 'Acoustic Country ballad backing track',
        color: 'var(--amber)',
    },
    {
        id: 'edm',
        name: 'EDM',
        icon: '🎧',
        promptTemplate: 'Electronic dance music backing track with synth pads',
        color: 'var(--cyan)',
    },
    {
        id: 'rap',
        name: 'Hip-Hop',
        icon: '🎤',
        promptTemplate: 'Hip-hop trap beat backing track with 808 bass',
        color: 'var(--violet)',
    },
    {
        id: 'rnb',
        name: 'R&B',
        icon: '💜',
        promptTemplate: 'Smooth R&B soul backing track',
        color: 'var(--rose)',
    },
    {
        id: 'jazz',
        name: 'Jazz',
        icon: '🎷',
        promptTemplate: 'Jazz fusion backing track with piano and brass',
        color: 'var(--emerald)',
    },
    {
        id: 'rock',
        name: 'Rock',
        icon: '🎸',
        promptTemplate: 'Rock backing track with electric guitar and live drums',
        color: 'var(--text-primary)',
    },
    {
        id: 'latin',
        name: 'Latin',
        icon: '💃',
        promptTemplate: 'Latin reggaeton backing track with percussion',
        color: 'var(--amber)',
    },
    {
        id: 'classical',
        name: 'Classical',
        icon: '🎻',
        promptTemplate: 'Orchestral classical arrangement backing track',
        color: 'var(--cyan-dim)',
    },
];

export function createEmptyJob(fileName: string, file?: File): PipelineJob {
    return {
        id: crypto.randomUUID(),
        fileName,
        originalFile: file,
        status: 'idle',
        phase1: { status: 'idle', progress: 0 },
        phase2: { status: 'idle', selectedGenres: [], generatedTracks: [], progress: 0 },
        phase3: { status: 'idle', extractedStems: [], progress: 0 },
        phase4: { status: 'idle', syncReady: false, countInBars: 1, progress: 0 },
        createdAt: new Date(),
    };
}

export function buildSunoPrompt(genre: Genre, bpm: number, key: string): string {
    return `${genre.promptTemplate}, ${bpm} BPM, ${key}`;
}
