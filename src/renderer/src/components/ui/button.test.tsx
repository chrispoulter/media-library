// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Button } from './button';

afterEach(cleanup);

it('invokes an enabled button but not a disabled one', () => {
    const click = vi.fn();

    const result = render(<Button onClick={click}>Save</Button>);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(click).toHaveBeenCalledTimes(1);
    result.rerender(
        <Button onClick={click} disabled>
            Save
        </Button>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(click).toHaveBeenCalledTimes(1);
});
