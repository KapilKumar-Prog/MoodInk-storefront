(function () {
  "use strict";

  window.__BRAND__ = {
    name: "MoodInk",
    tagline: "Doodles digitales para dar vida a tus ideas",
    email: "doodles@moodink.es",
    instagram: "https://www.instagram.com/moodink_oficial/",
    tiktok: "https://www.tiktok.com/@moodink_oficial",
    pinterest: "https://pinterest.com/moodink",
    twitter: "https://twitter.com/moodink",

    stats: [
      { num: "95", label: "Recursos digitales" },
      { num: "18", label: "Colecciones disponibles" },
      { num: "3",  label: "Formatos de catálogo" }
    ],

    categories: [
      { icon: "🎭", name: "Packs temáticos", desc: "Carnaval, Halloween, Navidad y San Valentín con 6 ilustraciones por colección.", href: "#packs" },
      { icon: "✏️", name: "Packs doodles",   desc: "Cinco colecciones listas para usar: variados, comidas, trabajo y países.", href: "#packs" },
      { icon: "🎨", name: "Color-in",        desc: "Láminas para colorear organizadas por hogar, momentos, deporte, tiempo y estilo cute.", href: "#catalogo" },
      { icon: "💌", name: "Personalizados",  desc: "Tu idea convertida en doodle exclusivo. 100% único.", href: "#personalizados" }
    ],

    products: [
      { id: "t-carnaval", name: "Pack Carnaval",      cat: "Temáticos", price: "11,99€", rating: "5.0", tags: ["nuevo"],   imageCount: 6, photo: "assets/catalog/tematicos/carnaval/image00001.png" },
      { id: "t-halloween", name: "Pack Halloween",    cat: "Temáticos", price: "11,99€", rating: "5.0", tags: ["popular"], imageCount: 6, photo: "assets/catalog/tematicos/halloween/image00001.png" },
      { id: "t-navidad", name: "Pack Navidad",        cat: "Temáticos", price: "11,99€", rating: "5.0", tags: ["popular"], imageCount: 6, photo: "assets/catalog/tematicos/navidad/image00001.png" },
      { id: "t-valentin", name: "Pack San Valentín",  cat: "Temáticos", price: "11,99€", rating: "5.0", tags: ["oferta"],  imageCount: 6, photo: "assets/catalog/tematicos/san-valentin/image00001.png" },

      { id: "d-varios-1", name: "Doodles Variados 1", cat: "Doodles", price: "9,99€", rating: "4.9", tags: ["nuevo"],   imageCount: 5, photo: "assets/catalog/doodles/variados-1/image00001.png" },
      { id: "d-varios-2", name: "Doodles Variados 2", cat: "Doodles", price: "9,99€", rating: "4.9", tags: [],          imageCount: 5, photo: "assets/catalog/doodles/variados-2/image00001.png" },
      { id: "d-comidas", name: "Doodles Comidas",     cat: "Doodles", price: "9,99€", rating: "5.0", tags: ["popular"], imageCount: 5, photo: "assets/catalog/doodles/comidas/image00001.png" },
      { id: "d-trabajo", name: "Doodles Trabajo",     cat: "Doodles", price: "9,99€", rating: "4.8", tags: [],          imageCount: 5, photo: "assets/catalog/doodles/trabajo/image00001.png" },
      { id: "d-paises", name: "Doodles Países",       cat: "Doodles", price: "9,99€", rating: "4.9", tags: ["nuevo"],   imageCount: 5, photo: "assets/catalog/doodles/paises/image00001.png" },

      { id: "c-hogar-1", name: "Color-in Hogar 1",    cat: "Color-in", price: "10,99€", rating: "5.0", tags: ["popular"], imageCount: 6, photo: "assets/catalog/color-in/hogar-1/image00001.png" },
      { id: "c-hogar-2", name: "Color-in Hogar 2",    cat: "Color-in", price: "10,99€", rating: "5.0", tags: [],          imageCount: 5, photo: "assets/catalog/color-in/hogar-2/image00001.png" },
      { id: "c-momentos", name: "Color-in Momentos",  cat: "Color-in", price: "10,99€", rating: "4.9", tags: ["nuevo"],   imageCount: 5, photo: "assets/catalog/color-in/momentos/image00001.png" },
      { id: "c-mas-cosas", name: "Color-in Más Cosas", cat: "Color-in", price: "10,99€", rating: "4.9", tags: [],         imageCount: 5, photo: "assets/catalog/color-in/mas-cosas/image00001.png" },
      { id: "c-deporte", name: "Color-in Deporte",    cat: "Color-in", price: "10,99€", rating: "4.8", tags: [],          imageCount: 5, photo: "assets/catalog/color-in/deporte/image00001.png" },
      { id: "c-tiempo", name: "Color-in Tiempo",      cat: "Color-in", price: "10,99€", rating: "4.9", tags: ["oferta"],  imageCount: 5, photo: "assets/catalog/color-in/tiempo/image00001.png" },
      { id: "c-cute-1", name: "Color-in Cute 1",      cat: "Color-in", price: "10,99€", rating: "5.0", tags: ["popular"], imageCount: 5, photo: "assets/catalog/color-in/cute-1/image00001.png" },
      { id: "c-cute-2", name: "Color-in Cute 2",      cat: "Color-in", price: "10,99€", rating: "5.0", tags: [],          imageCount: 5, photo: "assets/catalog/color-in/cute-2/image00001.png" },
      { id: "c-cute-3", name: "Color-in Cute 3",      cat: "Color-in", price: "10,99€", rating: "4.9", tags: [],          imageCount: 5, photo: "assets/catalog/color-in/cute-3/image00001.png" }
    ],

    packs: [
      { emoji: "🎭", name: "Pack Temáticos", items: "4 colecciones: carnaval, Halloween, Navidad y San Valentín", price: "11,99€", original: "18,99€", pct: "-40%" },
      { emoji: "✏️", name: "Pack Doodles",   items: "5 colecciones con 25 doodles variados y temáticos",          price: "9,99€",  original: "13,50€", pct: "-25%" },
      { emoji: "🎨", name: "Pack Color-in",  items: "9 colecciones con 46 láminas para colorear",                 price: "10,99€", original: "15,99€", pct: "-31%" },
      { emoji: "💌", name: "Personalizado",  items: "Tu pack a medida con estilo MoodInk",                         price: "6,99€",  original: "11,00€", pct: "-36%" }
    ],

    testimonials: [
      { initials: "LA", name: "Laura Antúnez",   role: "Content Creator · Madrid",   rating: 5, text: "Los doodles de MoodInk han transformado mis publicaciones de Instagram. Son adorables, únicos y se descargan en segundos. Totalmente recomendable." },
      { initials: "MR", name: "Marcos Rivas",    role: "Emprendedor · Barcelona",    rating: 5, text: "Compré un pack digital para mi tienda y lo recibí al momento. Los archivos venían listos para usar y el proceso fue muy sencillo." },
      { initials: "CI", name: "Carmen Iglesias", role: "Docente · Sevilla",          rating: 5, text: "Como profesora, uso los doodles en mis presentaciones y fichas de clase. Mis alumnos adoran el estilo y a mí me facilita mucho el trabajo creativo." }
    ],

    audience: [
      { icon: "🎓", label: "Estudiantes" },
      { icon: "📸", label: "Creadores de contenido" },
      { icon: "🏢", label: "Marcas" },
      { icon: "✏️", label: "Diseñadores" },
      { icon: "📚", label: "Profesores" },
      { icon: "🚀", label: "Emprendedores" },
      { icon: "🎨", label: "Artistas" }
    ],

    filterChips: ["Todos", "Temáticos", "Doodles", "Color-in", "Novedades", "Populares", "Ofertas"]
  };
})();
