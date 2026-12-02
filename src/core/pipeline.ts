import { load } from "./phaseLoad.js";
import { buildTurns } from "./phaseBuildTurns.js";
import { merge } from "./phaseMerge.js";
import { detect } from "./phaseOperations.js";
import { render } from "./phaseRender.js";
import { layout } from "./phaseLayout.js";
import { build, type Mode } from "./phaseCanvas.js";
import { write } from "./phaseWrite.js";

export interface ConvertOptions {
    mode?: Mode;
    vaultPrefix?: string;
    writeLog?: boolean;
    onWarning?: (line: string) => void;
}

export function convert(inputPath: string, outputPath: string, options: ConvertOptions = {}): void {
    const { mode = "text", vaultPrefix = "", writeLog = false, onWarning } = options;
    const warningLines: string[] | undefined = writeLog ? [] : undefined;
    const warnings = onWarning ? (line: string) => {
        onWarning(line);
        warningLines?.push(line);
    } : warningLines;
    const raw = load(inputPath);
    const localRoots = buildTurns(raw, warnings);
    const roots = merge(localRoots);
    const operations = detect(raw, roots);
    const { cardRoots, resources } = render(raw, roots, operations, warnings);
    const positions = layout(cardRoots);
    const { canvas, files } = build(cardRoots, positions, { mode, vaultPrefix });
    write(raw, canvas, files, resources, outputPath, warningLines);
}
