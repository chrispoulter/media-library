import type { DesktopApi } from '../../shared/contracts';

declare global {
    interface Window {
        api: DesktopApi;
    }
}

export {};
