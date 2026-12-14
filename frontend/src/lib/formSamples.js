export function withAvailableSampleName(sample, records) {
  const names = new Set(records.map(({ name }) => name.trim().toLowerCase()))
  let name = sample.name

  for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1) {
    name = `${sample.name} (${suffix})`
  }

  return { ...sample, name }
}
