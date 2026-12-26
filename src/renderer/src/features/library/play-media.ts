import { toast } from 'sonner';

export async function playMedia(id: string) {
    try {
        await window.api.library.play(id);
    } catch {
        toast.error(
            'Unable to open this file. Check that it is available and that a media player is installed.'
        );
    }
}
