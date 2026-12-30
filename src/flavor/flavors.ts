export type Ingredient = { name: string; amount: string; ml: number }

export type FlavorColors = {
  bg: string
  glow: string
  word: string
  glass: string
  label: string
  labelInk: string
  surface: string
  liquidTop: string
  liquidMid: string
  liquidBottom: string
  splashDark: string
  splashMid: string
  splashLight: string
}

export type Flavor = {
  id: string
  /** Nombre corto: el que se escribe en grande y se ajusta al mismo ancho. */
  name: string
  fullName: string
  companion?: string
  description: string
  price: number
  /** Lo cambia el panel (src/catalogo.ts). Sin datos, se vende. */
  photo?: string | null
  available?: boolean
  hidden?: boolean
  /** De arriba abajo, tal y como se ven en el vaso. Suman 400 ml. */
  ingredients: [Ingredient, Ingredient, Ingredient, Ingredient]
  colors: FlavorColors
}

export const FLAVORS: Flavor[] = [
  {
    id: 'matcha',
    name: 'Matcha',
    fullName: 'Matcha',
    description: 'Té matcha batido al momento sobre leche de avena, con el hielo hasta arriba.',
    price: 4.4,
    ingredients: [
      { name: 'Hielo', amount: '110 g', ml: 110 },
      { name: 'Té matcha batido', amount: '90 ml', ml: 90 },
      { name: 'Leche de avena', amount: '170 ml', ml: 170 },
      { name: 'Sirope de agave', amount: '30 ml', ml: 30 },
    ],
    colors: {
      bg: '#0f3b22', glow: '#2f7438', word: '#bfe36a', glass: '#d9f2c2', label: '#f3f1d6', labelInk: '#1c5a2e',
      surface: '#a4cc58', liquidTop: '#6fa32f', liquidMid: '#e9eecb', liquidBottom: '#c3cf7c',
      splashDark: '#3f7a22', splashMid: '#86b93c', splashLight: '#e8f5b0',
    },
  },
  {
    id: 'caramelo',
    name: 'Caramelo',
    fullName: 'Caramelo',
    description: 'Café solo, leche fría y caramelo salado que baja despacio por el vaso.',
    price: 4.4,
    ingredients: [
      { name: 'Hielo', amount: '110 g', ml: 110 },
      { name: 'Café solo', amount: '70 ml', ml: 70 },
      { name: 'Leche entera', amount: '170 ml', ml: 170 },
      { name: 'Caramelo salado', amount: '50 ml', ml: 50 },
    ],
    colors: {
      bg: '#4a1e0a', glow: '#974a14', word: '#ffb24a', glass: '#ffe3bc', label: '#ffe9c7', labelInk: '#7a3208',
      surface: '#c98a4b', liquidTop: '#7d3f17', liquidMid: '#e8c08c', liquidBottom: '#b8620f',
      splashDark: '#8f430b', splashMid: '#d9821f', splashLight: '#ffdd96',
    },
  },
  {
    id: 'fresa',
    name: 'Fresa',
    fullName: 'Fresa',
    description: 'Fresa triturada en el fondo y leche fresca encima. Remuévela o déjala a capas.',
    price: 4.4,
    ingredients: [
      { name: 'Hielo', amount: '100 g', ml: 100 },
      { name: 'Leche fresca', amount: '110 ml', ml: 110 },
      { name: 'Yogur líquido', amount: '80 ml', ml: 80 },
      { name: 'Fresa triturada', amount: '110 ml', ml: 110 },
    ],
    colors: {
      bg: '#5a0b26', glow: '#b02648', word: '#ff8fa3', glass: '#ffd6de', label: '#fff0ee', labelInk: '#b3132f',
      surface: '#fbd3d8', liquidTop: '#fbc4cc', liquidMid: '#f58ca0', liquidBottom: '#c4152f',
      splashDark: '#b01030', splashMid: '#f2607b', splashLight: '#ffdce1',
    },
  },
  {
    id: 'mango',
    name: 'Mango',
    fullName: 'Mango-Maracuyá',
    companion: 'Con maracuyá',
    description: 'Mango maduro triturado con pulpa de maracuyá, semillas incluidas.',
    price: 4.4,
    ingredients: [
      { name: 'Hielo', amount: '110 g', ml: 110 },
      { name: 'Agua con gas', amount: '60 ml', ml: 60 },
      { name: 'Mango triturado', amount: '150 ml', ml: 150 },
      { name: 'Pulpa de maracuyá', amount: '80 ml', ml: 80 },
    ],
    colors: {
      bg: '#7a3a00', glow: '#cf7404', word: '#ffd23a', glass: '#fff0b8', label: '#5b1d45', labelInk: '#ffd23a',
      surface: '#ffd765', liquidTop: '#ffcb45', liquidMid: '#ffa31c', liquidBottom: '#ee6410',
      splashDark: '#e06a00', splashMid: '#ffb01f', splashLight: '#fff0a6',
    },
  },
  {
    id: 'arandano',
    name: 'Arándano',
    fullName: 'Arándano-Lavanda',
    companion: 'Con lavanda',
    description: 'Arándano triturado, infusión fría de lavanda y un toque de leche de avena.',
    price: 4.4,
    ingredients: [
      { name: 'Hielo', amount: '110 g', ml: 110 },
      { name: 'Leche de avena', amount: '90 ml', ml: 90 },
      { name: 'Infusión de lavanda', amount: '90 ml', ml: 90 },
      { name: 'Arándano triturado', amount: '110 ml', ml: 110 },
    ],
    colors: {
      bg: '#1e1650', glow: '#4a3ab4', word: '#b6a6ff', glass: '#e0daff', label: '#e6deff', labelInk: '#3b2a9e',
      surface: '#dcd0f7', liquidTop: '#cdbbf2', liquidMid: '#8a66d6', liquidBottom: '#35197f',
      splashDark: '#3b1f96', splashMid: '#7e5be0', splashLight: '#dcd0ff',
    },
  },
  {
    id: 'cacao',
    name: 'Cacao',
    fullName: 'Cacao',
    description: 'Cacao puro fundido en leche fría, con nata líquida flotando arriba.',
    price: 4.4,
    ingredients: [
      { name: 'Hielo', amount: '100 g', ml: 100 },
      { name: 'Nata líquida', amount: '50 ml', ml: 50 },
      { name: 'Leche entera', amount: '170 ml', ml: 170 },
      { name: 'Cacao puro fundido', amount: '80 ml', ml: 80 },
    ],
    colors: {
      bg: '#2b130f', glow: '#6e3628', word: '#f2b59a', glass: '#f6dccb', label: '#f7d9c6', labelInk: '#4a1d12',
      surface: '#f7eadc', liquidTop: '#f0dcc8', liquidMid: '#8c5238', liquidBottom: '#3b170d',
      splashDark: '#4a1f12', splashMid: '#96573a', splashLight: '#f0c9ae',
    },
  },
]

export const LAST = FLAVORS.length - 1
export const canOrder = ({ available, hidden }: Flavor) => available !== false && !hidden
