// Sample content. Names, services and prices are placeholders for a real shop's data.

export const barbers = [
  { id: "marco", name: "Marco Rossi", focus: "Precision and fades", services: ["skin-fade", "beard", "executive"] },
  { id: "alex", name: "Alex Chen", focus: "Colour and styling", services: ["color-melt", "shear-cut", "treatment"] },
  {
    id: "vikram",
    name: "Vikram Singh",
    focus: "All services",
    services: ["skin-fade", "beard", "executive", "color-melt", "shear-cut", "treatment"],
  },
];

export const services = [
  { id: "skin-fade", name: "Signature Skin Fade", price: "50", detail: "Clipper work with a hot towel finish" },
  { id: "beard", name: "Beard Architecture", price: "35", detail: "Steam, line-up and oil" },
  { id: "executive", name: "Executive Package", price: "80", detail: "Haircut, beard sculpting and facial massage" },
  { id: "color-melt", name: "Advanced Color Melt", price: "180+", detail: "Balayage for depth and dimension" },
  { id: "shear-cut", name: "Precision Shear Cut", price: "75", detail: "A structure cut to your face shape" },
  { id: "treatment", name: "Hair Treatment", price: "120", detail: "Keratin infusion and scalp massage" },
];

export const barberById = (id) => barbers.find((barber) => barber.id === id);
export const serviceById = (id) => services.find((service) => service.id === id);
export const servicesFor = (barberId) => (barberById(barberId)?.services ?? []).map(serviceById);
