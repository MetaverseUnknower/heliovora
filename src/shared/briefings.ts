// The briefing videos (story and controls), one per language. Streamed from a URL rather than
// shipped in the scene: a World holds 100 MB in all (36 MB for an ENS name) and nine videos won't fit beside the game.
// A language without one shows the controls panel instead.
import { Lang } from './i18n'

export const BRIEFING_VIDEOS: Partial<Record<Lang, string>> = {
  // made by tools/briefing.py. The English ships in the scene; the translations stream from Galaxy Gardeners' media
  // storage (tools/upload_media.cjs, the host allowed in scene.json). v3: the short briefing (about a minute) with its infographics
  // the English streams too (playtest: "still aint seeing any graphics": the briefing screen showed no video at all).
  // The local preview's server answers a byte-range request with the whole file and no content type, and the explorer's
  // video player on macOS (AVFoundation) needs ranges to stream: the copy in the scene never played there
  en: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_en_v3.mp4',
  es: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_es_v3.mp4',
  pt: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_pt_v3.mp4',
  fr: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_fr_v3.mp4',
  de: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_de_v3.mp4',
  ru: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_ru_v3.mp4',
  zh: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_zh_v3.mp4',
  ja: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_ja_v3.mp4',
  ko: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/briefing/briefing_ko_v3.mp4'
}

/** The Heliovora documentary (../Heliovora-Documentary), on the museum's screen, one cut per language: too big for the
 *  World's storage (the English is 19 min, 80 MB), so it streams from Galaxy Gardeners' media storage
 *  (tools/upload_media.cjs; the host is in scene.json allowedMediaHostnames). Names are versioned: a new cut gets a
 *  new name. A language not yet voiced plays the English. */
/** Each briefing's running time (s), from its cut: when it's over you're taken to the carrier (the explorer sends this
 *  video player no 'ended' event). Keep in step with the uploaded cuts. */
export const BRIEFING_SECONDS: Partial<Record<Lang, number>> = {
  en: 60.7, es: 70.3, pt: 69.9, fr: 64.5, de: 69.2, ru: 66.4, zh: 69.8, ja: 70.6, ko: 63.8
}

export const DOCUMENTARIES: Partial<Record<Lang, string>> = {
  en: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_en_v1.mp4',
  es: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_es_v1.mp4',
  pt: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_pt_v1.mp4',
  fr: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_fr_v1.mp4',
  de: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_de_v1.mp4',
  ru: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_ru_v1.mp4',
  zh: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_zh_v1.mp4',
  ja: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_ja_v1.mp4',
  ko: 'https://d3leg80cqp7dv1.cloudfront.net/heliovora/documentary/heliovora_ko_v1.mp4'
}
export const documentaryFor = (lang: Lang) => DOCUMENTARIES[lang] ?? DOCUMENTARIES.en ?? ''
/** Where they stream from (scene.json allowedMediaHostnames must list it). */
export const MEDIA_HOST = 'd3leg80cqp7dv1.cloudfront.net'
