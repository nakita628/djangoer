// Documentation rules: every exported function and class says what it is for. People and AI read
// the TSDoc before the body.
//
//   require-tsdoc  every exported function / class carries TSDoc
import { TEST_FILE, exportedDeclarations, getFilename, leadingTsdoc } from './helpers.js'

export const docRules = {
  // Why: an exported function or class is used by people who did not write it. A TSDoc comment
  //      right above it says what it is for, before anyone reads the body.
  //   NG: export function inputOf(field: Field) { … }                 // no TSDoc
  //   OK: /** The editor a field's values are typed into. *\/
  //       export function inputOf(field: Field) { … }
  'require-tsdoc': {
    meta: { docs: { description: 'exported functions and classes must carry TSDoc' } },
    create(context) {
      if (TEST_FILE.test(getFilename(context))) return {}
      return {
        ExportNamedDeclaration(node) {
          for (const { name, kind, node: target } of exportedDeclarations(node)) {
            if (leadingTsdoc(context, target) !== null) continue
            context.report({
              node: target,
              message: `\`${name}\` is exported, so it needs a TSDoc comment (/** … */) right above it saying what it ${kind === 'class' ? 'represents' : 'does'}. People and AI read the TSDoc before they read the body.`,
            })
          }
        },
      }
    },
  },
}
