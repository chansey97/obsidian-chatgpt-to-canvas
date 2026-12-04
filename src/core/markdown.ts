// Apply text substitutions only outside code. Preserve the original delimiters and line endings.
export function mapProse(text: string, transform: (prose: string) => string): string {
    let output = "";
    let prose = "";
    let fence = "";
    let marker = "\0";
    while (text.includes(marker)) marker += "\0";
    function flush(): void {
        const spans = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;
        const saved: string[] = [];
        // Keep the surrounding link intact when its label contains inline code.
        const masked = prose.replace(spans, span => marker + (saved.push(span) - 1) + marker);
        const transformed = transform(masked);
        output += saved.length
            ? transformed.replace(new RegExp(marker + "(\\d+)" + marker, "g"), (_, i) => saved[Number(i)])
            : transformed;
        prose = "";
    }
    for (const [line] of text.matchAll(/[^\n]*\n|[^\n]+$/g)) {
        const marker = /^ {0,3}(`{3,}|~{3,})(.*)/.exec(line);
        if (fence) {
            output += line;
            if (marker && marker[1].startsWith(fence) && !marker[2].trim()) fence = "";
        } else if (marker || /^(?: {4}|\t)/.test(line)) {
            flush();
            output += line;
            if (marker) fence = marker[1];
        } else {
            prose += line;
        }
    }
    flush();
    return output;
}

type LinkVisitor = (original: string, label: string, target: string, image: boolean) => string;

function closingDelimiter(text: string, start: number, open: string, close: string): number {
    let depth = 1;
    let angle = open === "(" && text[start + 1] === "<";
    for (let i = start + 1; i < text.length && text[i] !== "\n"; i++) {
        const ch = text[i];
        if (ch === "\\") i++;
        else if (angle) angle = ch !== ">";
        else if (ch === open) depth++;
        else if (ch === close && --depth === 0) return i;
    }
    return -1;
}

export function mapLinks(text: string, visit: LinkVisitor): string {
    const definitions = new Map<string, string>();
    const definition = /^ {0,3}\[([^\]\n]+)\]:[ \t]*(?:<([^>\n]+)>|(\S+))[^\n]*$/gm;
    const key = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();
    if (text.includes("]:")) {
        mapProse(text, prose => {
            for (const [, label, angle, plain] of prose.matchAll(definition)) {
                if (!definitions.has(key(label))) definitions.set(key(label), angle ?? plain);
            }
            return prose;
        });
    }
    const replacedReferences = new Set<string>();
    const retainedReferences = new Set<string>();
    function rewrite(prose: string): string {
        const opening = /(!?)\[/g;
        let result = "";
        let start = 0;
        let match: RegExpExecArray | null;
        while ((match = opening.exec(prose))) {
            if (prose[match.index - 1] === "\\") continue;
            const labelStart = opening.lastIndex;
            const labelEnd = closingDelimiter(prose, labelStart - 1, "[", "]");
            if (labelEnd < 0) continue;
            const label = prose.slice(labelStart, labelEnd);
            const next = labelEnd + 1;
            let end = labelEnd;
            let target: string | undefined;
            let reference: string | undefined;
            if (prose[next] === "(") {
                end = closingDelimiter(prose, next, "(", ")");
                if (end < 0) continue;
                const dest = prose.slice(next + 1, end).trim();
                target = dest.startsWith("<") ? dest.slice(1, dest.indexOf(">"))
                    : dest.replace(/\s+(?:"[^"]*"|'[^']*'|\([^()]*\))$/, "");
            } else {
                if (!definitions.size || prose[next] === ":") continue;
                reference = key(label);
                if (prose[next] === "[") {
                    end = closingDelimiter(prose, next, "[", "]");
                    if (end < 0) continue;
                    reference = key(prose.slice(next + 1, end) || label);
                }
                target = definitions.get(reference);
                if (!target) continue;
            }
            const inner = label.includes("![") ? rewrite(label) : label;
            const original = prose.slice(match.index, labelStart) + inner + prose.slice(labelEnd, end + 1);
            const replacement = visit(original, inner, target, Boolean(match[1]));
            if (reference) {
                // A notice appended after the original reference still needs its definition.
                if (replacement.startsWith(original)) retainedReferences.add(reference);
                else replacedReferences.add(reference);
            }
            result += prose.slice(start, match.index) + replacement;
            start = end + 1;
            opening.lastIndex = start;
        }
        return result + prose.slice(start);
    }
    const result = mapProse(text, rewrite);
    for (const ref of retainedReferences) replacedReferences.delete(ref);
    if (!replacedReferences.size) return result;
    return mapProse(result, prose => prose.replace(definition, (line, label: string) =>
        replacedReferences.has(key(label)) ? "" : line));
}

export function codeBlock(text: string, language = ""): string {
    const runs = text.match(/`+/g) ?? [];
    const length = runs.reduce((n, run) => Math.max(n, run.length + 1), 3);
    const fence = "`".repeat(length);
    return `${fence}${language}\n${text}${text.endsWith("\n") ? "" : "\n"}${fence}`;
}

// Some Exporter fallbacks escape a whole equation as prose. Restore it only if the raw message confirms it.
export function fallbackMarkdown(fallback: string, original: string): string {
    if (!fallback.includes("\\$") || !original.includes("$")) return fallback;
    const formulas = new Set<string>();
    mapProse(original, text => {
        for (const [formula] of text.matchAll(/\$\$[\s\S]+?\$\$|\$[^\n$]+?\$/g)) formulas.add(formula);
        return text;
    });
    return mapProse(fallback, text => text.replace(/\\\$\\\$[\s\S]+?\\\$\\\$|\\\$[^\n$]+?\\\$/g, escaped => {
        const formula = escaped.replace(/\\([!-/:-@[-`{-~])/g, "$1");
        return formulas.has(formula) ? formula : escaped;
    }));
}
