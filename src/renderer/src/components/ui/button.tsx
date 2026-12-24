import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/utils';

const buttonVariants = cva(
    'inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
    {
        variants: {
            size: { sm: 'h-8 px-3 text-xs', default: '' },
            variant: {
                default:
                    'bg-primary text-primary-foreground hover:bg-primary/90',
                outline: 'border border-border bg-background hover:bg-muted',
                ghost: 'hover:bg-muted',
            },
        },
        defaultVariants: { variant: 'default', size: 'default' },
    }
);

export function Button({
    className,
    variant,
    size,
    type = 'button',
    ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
    return (
        <button
            type={type}
            className={cn(buttonVariants({ variant, size, className }))}
            {...props}
        />
    );
}
