import type { Emotion } from './data/emotionResults'
import daisyImage from './assets/pict/Daisy-result.png'
import blueGlobeThistleImage from './assets/pict/Blue Globe Thistle-result.png'
import peachRoseImage from './assets/pict/Peach Rose-result.png'
import stripedCarnationImage from './assets/pict/Striped Carnation-result.png'
import sunflowerImage from './assets/pict/Sunflower-result.png'
import playerInfoBackground from './assets/player-info-bg.webp'
import resultBackground from './assets/result-page-bg.webp'
import contentCard from './assets/q1-content-card.png'

const questionAssets = Object.entries(import.meta.glob<string>(
  ['./assets/q[1-7]-*.webp', './assets/q[1-7]-*.png', '!./assets/q[1-7]-garden-bg.png'],
  { eager: true, query: '?url', import: 'default' },
))

export const resultFlowerImages: Record<Emotion, string> = {
  Hope: sunflowerImage,
  Anxiety: peachRoseImage,
  Serenity: daisyImage,
  Sadness: stripedCarnationImage,
  Frustration: blueGlobeThistleImage,
}

const seenAssets = new Set<string>()

function preloadImage(src: string) {
  if (seenAssets.has(src)) {
    return
  }

  seenAssets.add(src)

  const image = new Image()
  image.decoding = 'async'
  image.fetchPriority = 'low'
  image.onerror = () => seenAssets.delete(src)
  image.src = src
}

export function preloadNextPage(page: string, emotion?: Emotion) {
  if (page === 'player-info') {
    preloadImage(playerInfoBackground)
  } else if (page === 'result') {
    preloadImage(resultBackground)
    preloadImage(contentCard)
    if (emotion) preloadImage(resultFlowerImages[emotion])
  } else if (/^q[1-7]$/.test(page)) {
    preloadImage(contentCard)
    for (const [path, url] of questionAssets) {
      if (path.startsWith(`./assets/${page}-`)) preloadImage(url)
    }
  }
}
