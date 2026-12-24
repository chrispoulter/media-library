import { screen, type BrowserWindow, type Rectangle } from 'electron';
import Store from 'electron-store';
import { z } from 'zod';

const schema = z.object({
    x: z.number().int(),
    y: z.number().int(),
    width: z.number().int().min(640),
    height: z.number().int().min(480),
    maximized: z.boolean(),
});

type WindowState = z.infer<typeof schema>;

export function intersectsDisplay(
    bounds: Rectangle,
    workArea: Rectangle
): boolean {
    const width =
        Math.min(bounds.x + bounds.width, workArea.x + workArea.width) -
        Math.max(bounds.x, workArea.x);

    const height =
        Math.min(bounds.y + bounds.height, workArea.y + workArea.height) -
        Math.max(bounds.y, workArea.y);

    return width >= 100 && height >= 100;
}

export class WindowStateStore {
    private readonly store = new Store<{ window?: WindowState }>({
        name: 'window-state',
    });

    load() {
        const state = schema.safeParse(this.store.get('window'));

        if (
            state.success &&
            screen
                .getAllDisplays()
                .some((display) =>
                    intersectsDisplay(state.data, display.workArea)
                )
        ) {
            return state.data;
        }

        return { width: 1100, height: 760, maximized: false };
    }

    save(window: BrowserWindow) {
        if (window.isMinimized()) {
            return;
        }

        this.store.set('window', {
            ...window.getNormalBounds(),
            maximized: window.isMaximized(),
        });
    }
}
