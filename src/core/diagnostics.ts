export type WarningTarget = string[] | ((line: string) => void);

export function warn(message: string, target?: WarningTarget): void {
    const line = `WARNING: ${message}`;
    if (typeof target === "function") {
        target(line);
    } else {
        process.stderr.write(line + "\n");
        target?.push(line);
    }
}
