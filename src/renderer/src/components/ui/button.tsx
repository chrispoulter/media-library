import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

const baseClasses =
    'inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50';

const variantClasses = {
    default: 'bg-primary text-primary-foreground hover:bg-primary/90',
    outline: 'border border-border bg-background hover:bg-muted',
    ghost: 'hover:bg-muted',
};

const sizeClasses = {
    default: '',
    sm: 'h-8 px-3 text-xs',
};

type ButtonProps = ComponentProps<'button'> & {
    variant?: keyof typeof variantClasses;
    size?: keyof typeof sizeClasses;
};

export function Button({
    className,
    variant = 'default',
    size = 'default',
    type = 'button',
    ...props
}: ButtonProps) {
    return (
        <button
            type={type}
            className={twMerge(
                baseClasses,
                sizeClasses[size],
                variantClasses[variant],
                className
            )}
            {...props}
        />
    );
}
