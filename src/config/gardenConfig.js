/**
 * Customizable configuration for the Christmas Love Garden.
 * Edit texts, colors, palettes, or timings below to personalize the gift.
 */
export const GARDEN_CONFIG = {
  meta: {
    title: 'Merry Christmas, My Love — 3D Christmas Love Garden',
    loadingTitle: 'A Christmas Garden of Love',
    loadingSubtitle: 'Gathering snowflakes, petals & starlight...',
  },

  /**
   * Core Christmas Love Garden Color Palette
   */
  colors: {
    midnightPurple: '#211633',
    christmasRed: '#C83E52',
    pineGreen: '#174C3A',
    snowWhite: '#FFF8F0',
    champagneGold: '#E8C98A',
    romanticPink: '#F5A9C8',
  },

  /**
   * Romantic Christmas & Heart Typography
   */
  story: {
    centerMessage: {
      mainTitle: 'Merry Christmas',
      secondaryTitle: 'I Love You',
      supporting: 'Even in the coldest winter, you will always be my warmest place.',
    },
    heartText: {
      primary: 'I LOVE YOU',
      secondary: 'Merry Christmas, My Love.',
      prompt: 'Click the glowing heart in the sky',
    },
    heartExplosionMessages: [
      'Every snowflake and every star carries my love to you.',
      'My heart blooms for you, this Christmas and always.',
      'You are my brightest star on the coldest winter night.',
    ],
    chapters: {
      1: {
        eyebrow: 'Chapter I · Snowfall & Roses',
        whisper: 'Where winter frost softens into petals and warm candlelight.',
      },
      2: {
        eyebrow: 'Chapter II · Beneath the Christmas Tree',
        whisper: 'Every golden light remembers the warmth of your smile.',
      },
      3: {
        eyebrow: 'Chapter III · Written in Starlight',
        whisper: 'Under the midnight aurora, my heart beats for you.',
      },
    },
  },

  ui: {
    desktopHint:
      'Drag to look · Hover petals · Click any flower to bloom · Click the glowing heart',
    mobileHint:
      'Touch & drag to look · Tap flowers to bloom · Tap the glowing heart',
    cinematicBadge: 'Cinematic Mode',
    exploreBadge: 'Free Exploration',
  },

  fallback: {
    title: 'Your Christmas Love Garden Awaits WebGL',
    description:
      'Your browser or device currently has WebGL disabled or unavailable, so the real-time 3D Christmas garden cannot render here.',
    suggestion:
      'Please enable hardware acceleration in your browser settings or open this experience in a modern desktop or mobile browser.',
    dedication: 'Merry Christmas · I Love You',
  },

  timings: {
    scene1Duration: 10.0,
    scene2Duration: 11.5,
    scene3Duration: 10.0,
  },

  /**
   * Christmas botanical flower palettes: red roses, white blossoms, pink tulips & frosted accents.
   */
  palettes: {
    rose: ['#C83E52', '#A62339', '#D94C64', '#FFF8F0', '#F5A9C8', '#C83E52'],
    tulip: ['#F5A9C8', '#EA82AC', '#F8C4D8', '#FFF8F0', '#C83E52', '#F5A9C8'],
    cosmos: ['#FFF8F0', '#F5A9C8', '#FBE3EE', '#E8C98A', '#FFF8F0'],
    daisy: ['#FFF8F0', '#FFF4E6', '#FDE7F0', '#FFF8F0'],
    lavender: ['#8C6BB8', '#B89EE0', '#FFF8F0', '#6E4F96', '#D6C4F2'],
  },

  atmosphere: {
    // Winter Dusk (optional Day/Dusk toggle in Explore mode)
    sunset: {
      zenith: '#211633',
      midSky: '#7A3B5E',
      horizon: '#D88394',
      fogColor: '#4A2748',
      fogDensity: 0.0135,
    },
    // Dreamy Midnight Purple & Navy Christmas Night
    night: {
      zenith: '#0B1026',
      midSky: '#211633',
      horizon: '#351F4E',
      fogColor: '#1E1431',
      fogDensity: 0.0125,
    },
  },
};
