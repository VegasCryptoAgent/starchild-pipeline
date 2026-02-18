/**
 * Suno API Client
 *
 * Wraps a Suno-compatible API for AI music generation.
 * Uses audio input feature: uploads a vocal stem + genre prompt
 * and generates a new backing track anchored to the vocal timing.
 *
 * Since Suno doesn't have an official public API, this client
 * targets third-party wrappers (sunoapi.org, musicapi.ai, etc.)
 * The interface can be adapted to whichever provider Brett chooses.
 */

const DEFAULT_BASE_URL = 'https://api.sunoapi.org/v1';

export interface SunoGenerateRequest {
    audio_url?: string;
    audio_file?: File | Blob;
    prompt: string;
    genre: string;
    bpm: number;
    key: string;
    duration?: number;
}

export interface SunoGenerateResponse {
    id: string;
    status: 'queued' | 'generating' | 'complete' | 'error';
    audio_url?: string;
    title?: string;
    error?: string;
}

export class SunoClient {
    private apiKey: string;
    private baseUrl: string;

    constructor(apiKey: string, baseUrl?: string) {
        this.apiKey = apiKey;
        this.baseUrl = baseUrl || DEFAULT_BASE_URL;
    }

    private headers() {
        return {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
        };
    }

    async generateFromVocal(request: SunoGenerateRequest): Promise<SunoGenerateResponse> {
        const body: Record<string, unknown> = {
            prompt: `${request.prompt}, ${request.bpm} BPM, ${request.key}`,
            genre: request.genre,
        };

        if (request.audio_url) {
            body.audio_input = request.audio_url;
        }

        const response = await fetch(`${this.baseUrl}/generate`, {
            method: 'POST',
            headers: this.headers(),
            body: JSON.stringify(body),
        });

        if (!response.ok) throw new Error(`Suno generate failed: ${response.statusText}`);
        return response.json();
    }

    async checkStatus(generationId: string): Promise<SunoGenerateResponse> {
        const response = await fetch(`${this.baseUrl}/status/${generationId}`, {
            headers: this.headers(),
        });

        if (!response.ok) throw new Error(`Suno status check failed: ${response.statusText}`);
        return response.json();
    }

    async pollUntilComplete(generationId: string, onProgress?: (status: string) => void): Promise<SunoGenerateResponse> {
        const maxAttempts = 60; // 5 minutes at 5s intervals
        let attempts = 0;

        while (attempts < maxAttempts) {
            const result = await this.checkStatus(generationId);

            if (onProgress) onProgress(result.status);

            if (result.status === 'complete') return result;
            if (result.status === 'error') throw new Error(result.error || 'Suno generation failed');

            await new Promise(resolve => setTimeout(resolve, 5000));
            attempts++;
        }

        throw new Error('Suno generation timed out');
    }
}

/**
 * Mock client for demo mode (no API key)
 */
export class MockSunoClient {
    async generateFromVocal(request: SunoGenerateRequest): Promise<SunoGenerateResponse> {
        await this.simulateDelay(800);
        return {
            id: `mock_gen_${request.genre}_${Date.now()}`,
            status: 'queued',
            title: `${request.genre} Version`,
        };
    }

    async pollUntilComplete(generationId: string, onProgress?: (status: string) => void): Promise<SunoGenerateResponse> {
        const statuses = ['queued', 'generating', 'generating', 'generating', 'complete'];
        for (const status of statuses) {
            await this.simulateDelay(600);
            if (onProgress) onProgress(status);
        }

        return {
            id: generationId,
            status: 'complete',
            audio_url: '#',
            title: 'Generated Track',
        };
    }

    private simulateDelay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
