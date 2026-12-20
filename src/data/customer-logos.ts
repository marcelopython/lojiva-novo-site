// LJV-327: logos de clientes para o carrossel (home e /para-lojas). Fonte única.
// Os 48 arquivos foram curados pelo T1 (lojiva-engineering/tasks/LJV-327-logos-clientes-carrossel/logos)
// e otimizados para webp 320×320 em src/assets/clientes. name = nome legível no logo; quando não é
// legível, "Cliente Lojiva". Ordem = ordem da lista enviada pelo Marcelo.
import type { ImageMetadata } from 'astro';

export type CustomerLogo = { src: ImageMetadata; name: string };

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/clientes/*.webp', { eager: true });

const LIST: [slug: string, name: string][] = [
  ['unicam-modas', "Unicam Modas"],
  ['drev', "Drev"],
  ['selaria-ms', "Selaria MS"],
  ['infinity-multimarcas', "Infinity Multimarcas"],
  ['ms-multimarcas', "MS Multimarcas"],
  ['gaby-multimarcas', "Gaby Multimarcas"],
  ['keks-company', "KEKS Company"],
  ['cliente-11', "Cliente Lojiva"],
  ['mais-do-man-shop', "Mais do Man Shop"],
  ['renaissance-joias', "Renaissance Joias"],
  ['macioni-co', "Macioni & Co."],
  ['cliente-16', "Cliente Lojiva"],
  ['premium-multimarcas', "Premium Multimarcas"],
  ['cliente-18', "Cliente Lojiva"],
  ['de-tudo-lingerie', "De Tudo Lingerie"],
  ['gabi-moda-intima', "Gabi Moda Íntima"],
  ['ja-imports', "JA Imports"],
  ['grupo-goliver', "Grupo Goliver"],
  ['ld-glasses', "LD Glasses"],
  ['j-artes', "J Artes"],
  ['expand-health', "Expand Health"],
  ['licitos-jeans', "Lícitos Jeans"],
  ['mirands', "Mirands"],
  ['sulua', "Suluá"],
  ['henriques-fornecedor', "Henrique's Fornecedor"],
  ['rf-storee', "RF Storee"],
  ['ranch-roots-multimarcas', "Ranch Roots Multimarcas"],
  ['cliente-39', "Cliente Lojiva"],
  ['dm-multimarcas', "DM Multimarcas"],
  ['belizario-store', "Belizario Store"],
  ['wc-store', "WC Store"],
  ['rafaelas-multimarcas', "Rafaela's Multimarcas"],
  ['lgrowth', "LGrowth"],
  ['isaa-closeett', "Isaa Closeett"],
  ['luxxuria-make-store', "Luxxúria Make Store"],
  ['supreme-multimarcas', "Supreme Multimarcas"],
  ['planeta-country', "Planeta Country"],
  ['ferramentas-do-barbeiro', "Ferramentas do Barbeiro"],
  ['lua-vaz-boutique', "Lua Vaz Boutique"],
  ['carlos-soares-consultoria', "Carlos Soares Consultoria"],
  ['donna-de-sy', "Donna de Sy"],
  ['nenafit', "Nenafit"],
  ['ana-maria-moda-fitness', "Ana Maria Moda Fitness"],
  ['scrub-store', "Scrub Store"],
  ['zafira', "Zafira"],
  ['makro-moto-bike', "Makro Moto Bike"],
  ['cliente-59', "Cliente Lojiva"],
  ['grafica-do-vale', "Gráfica do Vale"],
];

export const CUSTOMER_LOGOS: CustomerLogo[] = LIST.map(([slug, name]) => {
  const file = files[`../assets/clientes/${slug}.webp`];
  if (!file) throw new Error(`Logo de cliente não encontrado: ${slug}.webp`);
  return { src: file.default, name };
});
