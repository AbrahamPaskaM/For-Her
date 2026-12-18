/**
 * Customizable configuration for Christmas Love Garden V2.
 * Edit texts, palette, or timings below to personalize the gift.
 */
export const GARDEN_CONFIG = {
  meta: {
    title: 'Christmas Love Garden — A Surprise Made Just For You',
    loadingTitle: 'A Christmas Garden of Love',
    loadingSubtitle: 'Preparing snow, winter blooms & starlight...',
  },

  /**
   * V2 Refined Luxury Christmas Palette
   */
  colors: {
    midnightNavy: '#17152B',
    deepViolet: '#302342',
    pineGreen: '#174C35',
    champagneGold: '#E8C98A',
    snowWhite: '#FFF9F2',
    romanticRose: '#D98BAA',
    christmasRed: '#A82E43',
  },

  /**
   * Opening Veil & Romantic Typography
   */
  story: {
    opening: {
      prompt: 'A little Christmas surprise, made just for you.',
      buttonText: 'Open My Gift',
    },
    centerMessage: {
      mainTitle: 'Merry Christmas',
      secondaryTitle: 'I LOVE YOU',
      supporting: 'Even in the coldest winter, you will always be my warmest place.',
    },
    heartExplosionMessages: [
      'Every snowflake and every star carries my love to you.',
      'My heart blooms for you, this Christmas and always.',
      'You are my warmest light on the quietest winter night.',
    ],
  },

  ui: {
    desktopHint:
      'Drag to look · Hover petals · Click any flower to bloom · Click the heart in the sky',
    mobileHint: 'Drag to look · Tap flowers or heart',
    cinematicBadge: 'Cinematic Mode',
    exploreBadge: 'Free Exploration',
  },

  fallback: {
    title: 'Your Christmas Love Garden Awaits WebGL',
    description:
      'Your browser or device currently has WebGL disabled or unavailable, so the real-time 3D Christmas garden cannot render here.',
    suggestion:
      'Please enable hardware acceleration in your browser settings or open this experience in a modern desktop or mobile browser.',
    dedication: 'Merry Christmas · I LOVE YOU',
  },

  timings: {
    scene1Duration: 10.5,
    scene2Duration: 11.5,
    scene3Duration: 10.0,
  },

  /**
   * V2 Botanical Flower Palettes: red roses, pink tulips, white cosmos, small white daisies, Christmas-red blossoms.
   */
  palettes: {
    rose: ['#A82E43', '#C43850', '#8E2034', '#D94D65', '#A82E43'],
    tulip: ['#D98BAA', '#EA9EC0', '#F3C1D7', '#FFF9F2', '#C96A8E'],
    cosmos: ['#FFF9F2', '#FAF0EC', '#F6DCE7', '#FFF9F2'],
    daisy: ['#FFF9F2', '#FDF5EC', '#F7ECEE', '#FFF9F2'],
    lavender: ['#A82E43', '#7E5A9B', '#D98BAA', '#FFF9F2', '#9D3B55'],
  },

  atmosphere: {
    // Winter Dusk (optional Dusk toggle in Explore mode)
    sunset: {
      zenith: '#17152B',
      midSky: '#6C3859',
      horizon: '#C67B8E',
      fogColor: '#3B2344',
      fogDensity: 0.0135,
    },
    // Deep Midnight Indigo, Dark Plum & Velvety Violet Christmas Night
    night: {
      zenith: '#07081a',
      midSky: '#110d24',
      horizon: '#1a102e',
      fogColor: '#1a102e',
      fogDensity: 0.0138,
    },
  },
};
