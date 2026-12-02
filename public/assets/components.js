// Version 1 documents without an explicit component version use these definitions.
export const registry = Object.freeze({
  Texto: 1,
  Título: 1,
  Nota: 1,
  Imagem: 1,
  Galeria: 1,
  Link: 1,
  Diagrama: 1,
  Experimento: 1,
  Simulação: 1,
});
export const types = Object.keys(registry);
export const simulationDefaults = { min: 0, max: 100, rate: 1, initial: 0 };
export function calculate(config, x) {
  return config.initial + config.rate * x;
}
