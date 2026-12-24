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
    flowerMessages: [
      'You make my world bloom.',
      'Every flower reminds me of you.',
      'You are my favorite kind of beautiful.',
      'My favorite place is wherever you are.',
      'With you, every season feels like spring.',
    ],
    letter: {
      heading: 'Merry Christmas, My Love',
      paragraphs: [
        'I may not be able to give you the whole world, but I hope I can always make your little world a happier place.',
        'Thank you for being part of my story.',
      ],
      closing: 'I LOVE YOU.',
      closeButton: 'Close Letter',
    },
    personalGifts: [
      {
        id: 'gift-1',
        label: 'Gift 1',
        title: 'Thank You, Babe',
        message:
          'Beb makasih ya, sudah hadir di tahun ini. Mungkin tahun ini nggak selalu berjalan sesuai harapan ku, tapi aku senang karena tahun ini aku di pertemukan dengan kamu. Terima kasih sudah menjadi bagian dari hari-hariku. Aku harap kamu tahu kalau kehadiranmu berarti banyak buatku.',
      },
      {
        id: 'gift-2',
        label: 'Gift 2',
        title: 'Still With You',
        message:
          'Beb, kalau aku boleh berharap, aku ingin kita buat banyak cerita di tahun depan. Semoga kita tetap bersama, tetap saling support, dan tetap saling mendoakan satu sama lain. Aku masih ingin membuat cerita baru sama kamu walau jarak ini masih jauh T_T.',
      },
      {
        id: 'gift-3',
        label: 'Gift 3',
        title: 'Until We Meet',
        message:
          'Satu hal yang paling aku harapkan di tahun depan adalah bisa ketemu kamu secara langsung. Bukan cuma lewat layar atau suara, tapi benar-benar bisa duduk bareng, menghabiskan waktu, dan merayakan hari seperti natal, paskah, dan lainya. Semoga tahun depan kita nggak cuma punya rencana, tapi juga punya kesempatan untuk mewujudkannya.',
        photo: {
          src: '/images/our-memory.jpg',
          alt: 'Our moment together in the game',
          caption:
            'Mungkin sekarang kita cuma bisa ketemu di dalam game, tapi setiap momen bersamamu selalu berarti.',
        },
      },
      {
        id: 'gift-4',
        label: 'Gift 4',
        title: 'One Day, Together',
        message:
          'Nah, ini mungkin harapan yang agak random. Berhubung kamu suka sama pak wiwi wkwk, Mungkin suatu hari nanti, kita harus berkunjung ke rumah Pak wiwi berdua, Beb wkwk. Entah kapan bisa kejadian, tapi kayaknya bakal jadi salah satu cerita paling absurd sekaligus cerita yang tak pernah terlupakan.',
      },
    ],
    allGiftsCompleteMessage: 'Four little gifts, one big wish. I love you, Babe.',
    secretStarMessage:
      'Among all the stars in the universe, you will always be my favorite.',
    tutorial: {
      title: 'Welcome to My Little Christmas Garden',
      subtitle: 'Take your time. There are little surprises waiting for you.',
      items: [
        'Drag to explore the garden.',
        'Click flowers to discover messages.',
        'Open the Christmas gift.',
        'Touch the fireflies.',
        'Click the glowing heart.',
        'Make a wish.',
      ],
      buttonText: 'Start Exploring',
    },
  },

  atmospherePresets: {
    sunset: { key: 'sunset', label: 'Sunset', nightValue: 0.08 },
    twilight: { key: 'twilight', label: 'Twilight', nightValue: 0.52 },
    night: { key: 'night', label: 'Night', nightValue: 1.0 },
  },

  snowModes: {
    off: { key: 'off', label: 'Off', active: false, density: 0, speed: 0, size: 1 },
    light: { key: 'light', label: 'Light', active: true, density: 0.45, speed: 0.78, size: 0.88 },
    medium: { key: 'medium', label: 'Medium', active: true, density: 0.85, speed: 1.0, size: 1.0 },
    magical: { key: 'magical', label: 'Magical', active: true, density: 1.0, speed: 1.18, size: 1.12 },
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
