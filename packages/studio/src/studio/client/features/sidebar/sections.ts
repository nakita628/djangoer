/**
 * The models as the sidebar's sections, in the order the schema lists them: one section when the
 * project is one app (the models are the project's), else one per app, under its name.
 */
export function modelSections<M extends { readonly app: string }>(models: readonly M[]) {
  const groups = [...Map.groupBy(models, (model) => model.app)]
  return groups.length <= 1
    ? [{ title: 'Models', models }]
    : groups.map(([app, grouped]) => ({ title: `Models · ${app}`, models: grouped }))
}
