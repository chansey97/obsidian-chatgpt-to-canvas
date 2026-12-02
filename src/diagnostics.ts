export function warn(message: string, warningLines?: string[]): void {
    const line = `WARNING: ${message}`;
    process.stderr.write(line + "\n");
    warningLines?.push(line);
}
