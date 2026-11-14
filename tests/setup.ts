import { plugin } from 'bun';
import { compileModule } from 'svelte/compiler';
import ts from 'typescript';

if (typeof globalThis.document === 'undefined') {
	const classList = new Set<string>();
	(globalThis as any).document = {
		documentElement: {
			classList: {
				add: (cls: string) => classList.add(cls),
				remove: (cls: string) => classList.delete(cls),
				toggle: (cls: string, force?: boolean) => {
					const has = classList.has(cls);
					const shouldAdd = force !== undefined ? force : !has;
					if (shouldAdd) classList.add(cls);
					else classList.delete(cls);
					return shouldAdd;
				},
				contains: (cls: string) => classList.has(cls),
			},
			style: {},
		},
		createElement: () => ({
			style: {},
			setAttribute: () => {},
			appendChild: () => {},
			remove: () => {},
			select: () => {},
			getContext: () => null,
		}),
		body: {
			appendChild: () => {},
		},
		execCommand: () => true,
	};
}

plugin({
	name: 'svelte-ts-loader',
	setup(build) {
		build.onLoad({ filter: /\.svelte\.ts$/ }, async (args) => {
			const text = await Bun.file(args.path).text();
			const trans = ts.transpileModule(text, {
				compilerOptions: { target: ts.ScriptTarget.ESNext },
			});
			const compiled = compileModule(trans.outputText, {
				filename: args.path,
				dev: true,
			});
			return { contents: compiled.js.code, loader: 'js' };
		});
	},
});
