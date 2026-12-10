/**
 * Previsão do dia para a cidade do perfil (Open-Meteo: grátis, sem chave). Sem internet ou sem
 * cidade, devolve null e a usuária escolhe o clima na mão.
 */
import type { Clima } from './sugestoes';

export type Previsao = { cidade: string; max: number; min: number; chuva: number; clima: Clima };

/** Faixa de clima pela temperatura média do dia (°C). */
export function faixaDeClima(max: number, min: number): Clima {
  const media = (max + min) / 2;
  if (max >= 28 || media >= 24) return 'Calor';
  if (max <= 19 || media <= 16) return 'Frio';
  return 'Ameno';
}

const cache: Record<string, { dia: string; p: Previsao }> = {};

export async function previsaoDoDia(cidade: string, buscar: typeof fetch = fetch): Promise<Previsao | null> {
  const nome = cidade.split(',')[0].trim();
  if (!nome) return null;
  const hoje = new Date().toISOString().slice(0, 10);
  const c = cache[nome.toLowerCase()];
  if (c && c.dia === hoje) return c.p;
  try {
    const g = await (await buscar(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nome)}&count=1&language=pt&format=json`)).json();
    const lugar = g?.results?.[0];
    if (!lugar) return null;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lugar.latitude}&longitude=${lugar.longitude}`
      + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
    const d = (await (await buscar(url)).json())?.daily;
    const max = Number(d?.temperature_2m_max?.[0]), min = Number(d?.temperature_2m_min?.[0]);
    if (!Number.isFinite(max) || !Number.isFinite(min)) return null;
    const chuva = Number(d?.precipitation_probability_max?.[0]) || 0;
    const p: Previsao = { cidade: lugar.name ?? nome, max: Math.round(max), min: Math.round(min), chuva, clima: faixaDeClima(max, min) };
    cache[nome.toLowerCase()] = { dia: hoje, p };
    return p;
  } catch {
    return null;
  }
}
