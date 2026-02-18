/**
 * LALAL.AI API Client
 *
 * Wraps the LALAL.AI REST API for stem separation.
 * API Key is expected from settings (localStorage or env).
 *
 * Endpoints used:
 *  - POST /upload/   → returns source_id
 *  - POST /split/    → starts splitting job
 *  - GET  /check/    → polls for completion
 *  - GET  /download/ → fetches result stems
 */

const LALAL_BASE_URL = 'https://www.lalal.ai/api/v1';

export interface LalalUploadResponse {
    source_id: string;
    status: string;
}

export interface LalalSplitResponse {
    task_id: string;
    status: string;
}

export interface LalalStem {
    name: string;
    url: string;
    type: string;
}

export interface LalalCheckResponse {
    status: 'queued' | 'processing' | 'success' | 'error';
    progress: number;
    stems?: LalalStem[];
    error?: string;
}

export class LalalClient {
    private apiKey: string;

    constructor(apiKey: string) {
        this.apiKey = apiKey;
    }

    private headers() {
        return {
            'X-License-Key': this.apiKey,
            'Content-Type': 'application/json',
        };
    }

    async upload(file: File | Blob, fileName: string): Promise<LalalUploadResponse> {
        const formData = new FormData();
        formData.append('file', file, fileName);

        const response = await fetch(`${LALAL_BASE_URL}/upload/`, {
            method: 'POST',
            headers: { 'X-License-Key': this.apiKey },
            body: formData,
        });

        if (!response.ok) throw new Error(`LALAL upload failed: ${response.statusText}`);
        return response.json();
    }

    async split(sourceId: string, preset: string = 'vocals'): Promise<LalalSplitResponse> {
        const response = await fetch(`${LALAL_BASE_URL}/split/`, {
            method: 'POST',
            headers: this.headers(),
            body: JSON.stringify({
                source_id: sourceId,
                preset,
                enhanced_processing: true,
            }),
        });

        if (!response.ok) throw new Error(`LALAL split failed: ${response.statusText}`);
        return response.json();
    }

    async checkStatus(taskId: string): Promise<LalalCheckResponse> {
        const response = await fetch(`${LALAL_BASE_URL}/check/?task_id=${taskId}`, {
            headers: this.headers(),
        });

        if (!response.ok) throw new Error(`LALAL check failed: ${response.statusText}`);
        return response.json();
    }

    async pollUntilComplete(taskId: string, onProgress?: (p: number) => void): Promise<LalalCheckResponse> {
        const maxAttempts = 120; // 10 minutes at 5s intervals
        let attempts = 0;

        while (attempts < maxAttempts) {
            const result = await this.checkStatus(taskId);

            if (onProgress) onProgress(result.progress);

            if (result.status === 'success') return result;
            if (result.status === 'error') throw new Error(result.error || 'LALAL processing failed');

            await new Promise(resolve => setTimeout(resolve, 5000));
            attempts++;
        }

        throw new Error('LALAL processing timed out');
    }
}

/**
 * Mock client for demo mode (no API key)
 */
export class MockLalalClient {
    async upload(): Promise<LalalUploadResponse> {
        await this.simulateDelay(1000);
        return { source_id: `mock_src_${Date.now()}`, status: 'success' };
    }

    async split(): Promise<LalalSplitResponse> {
        await this.simulateDelay(500);
        return { task_id: `mock_task_${Date.now()}`, status: 'queued' };
    }

    async pollUntilComplete(_: string, onProgress?: (p: number) => void): Promise<LalalCheckResponse> {
        for (let i = 0; i <= 100; i += 10) {
            await this.simulateDelay(300);
            if (onProgress) onProgress(i);
        }

        return {
            status: 'success',
            progress: 100,
            stems: [
                { name: 'vocals.wav', url: '#', type: 'vocals' },
                { name: 'drums.wav', url: '#', type: 'drums' },
                { name: 'bass.wav', url: '#', type: 'bass' },
                { name: 'other.wav', url: '#', type: 'other' },
            ],
        };
    }

    private simulateDelay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
