import "dotenv/config";
import { hash } from "bcryptjs";
import { z } from "zod";
import { db } from "../src/lib/db";

async function seed() {
  // Create-only upserts make re-running the seed safe for staff edits.
  // All prices are USD cents (converted from KES at 133 KES = 1 USD).
  const roomTypes = [
    {
      slug: "standard-room",
      name: "Standard Room",
      description:
        "A welcoming retreat with warm natural textures, a comfortable double bed, and space to settle in at your own pace.",
      pricePerNight: 4900,
      maxAdults: 2,
      maxChildren: 0,
      images: ["/placeholder/standard-room.jpg"],
      amenities: ["Wi-Fi", "En-suite bathroom", "Workspace", "Tea & coffee"],
    },
    {
      slug: "deluxe-room",
      name: "Deluxe Room",
      description:
        "A little more room to unwind. Thoughtful details, soft linens, and a calm setting for slow mornings and restful evenings.",
      pricePerNight: 7100,
      maxAdults: 2,
      maxChildren: 1,
      images: ["/placeholder/deluxe-room.jpg"],
      amenities: ["Wi-Fi", "En-suite bathroom", "Lounge chair", "Tea & coffee"],
    },
    {
      slug: "premium-suite",
      name: "Premium Suite",
      description:
        "An inviting suite with a separate sitting area. Space for family, conversation, and the simple pleasure of an unhurried stay.",
      pricePerNight: 11300,
      maxAdults: 3,
      maxChildren: 1,
      images: ["/placeholder/premium-suite.jpg"],
      amenities: ["Wi-Fi", "Sitting area", "En-suite bathroom", "Tea & coffee"],
    },
    {
      slug: "executive-suite",
      name: "Executive Suite",
      description:
        "Our most spacious retreat, with generous living space and quiet corners for work or relaxation.",
      pricePerNight: 16500,
      maxAdults: 4,
      maxChildren: 0,
      images: ["/placeholder/executive-suite.jpg"],
      amenities: ["Wi-Fi", "Living area", "Workspace", "Tea & coffee"],
    },
  ];
  for (const [index, data] of roomTypes.entries()) {
    const roomType = await db.roomType.upsert({
      where: { slug: data.slug },
      update: {},
      create: { ...data, sortOrder: index },
    });
    for (let number = 1; number <= 3; number++) {
      const name = `${index + 1}0${number}`;
      await db.room.upsert({
        where: { name },
        update: {},
        create: { name, roomTypeId: roomType.id },
      });
    }
  }
  const venues = [
    {
      slug: "garden-pavilion",
      name: "Garden Pavilion",
      description:
        "Open-air celebrations, shared tables, and room for your biggest moments.",
      capacityStanding: 300,
      capacitySeated: 200,
      priceMorning: 37600,
      priceAfternoon: 37600,
      priceEvening: 48900,
      priceFullDay: 90200,
      images: ["/placeholder/garden-pavilion.jpg"],
    },
    {
      slug: "conference-hall",
      name: "Conference Hall",
      description:
        "A focused setting for meetings, workshops, and bringing people together.",
      capacityStanding: 120,
      capacitySeated: 80,
      priceMorning: 18800,
      priceAfternoon: 18800,
      priceEvening: 22600,
      priceFullDay: 45100,
      images: ["/placeholder/conference-hall.jpg"],
    },
    {
      slug: "lounge-private-area",
      name: "Lounge Private Area",
      description:
        "An intimate space for birthdays, private dinners, and easy conversation.",
      capacityStanding: 60,
      capacitySeated: 40,
      priceMorning: 11300,
      priceAfternoon: 11300,
      priceEvening: 18800,
      priceFullDay: 33800,
      images: ["/photos/celebration-terrace.jpg"],
    },
  ];
  const addons = [
    {
      name: "Catering buffet",
      description: "A buffet for each of your guests.",
      priceType: "PER_GUEST" as const,
      price: 1100,
    },
    {
      name: "PA system",
      description: "Sound for speeches and celebrations.",
      priceType: "FLAT" as const,
      price: 3800,
    },
    {
      name: "Projector & screen",
      description: "Presentation equipment for your event.",
      priceType: "FLAT" as const,
      price: 2300,
    },
    {
      name: "Basic décor",
      description: "A simple decorative setting.",
      priceType: "FLAT" as const,
      price: 11300,
    },
  ];
  for (const [index, data] of venues.entries()) {
    const venue = await db.venue.upsert({
      where: { slug: data.slug },
      update: {},
      create: { ...data, sortOrder: index },
    });
    for (const addon of addons) {
      const addOn = await db.addOn.upsert({
        where: { name: addon.name },
        update: {},
        create: addon,
      });
      await db.venueAddOn.upsert({
        where: { venueId_addOnId: { venueId: venue.id, addOnId: addOn.id } },
        update: {},
        create: { venueId: venue.id, addOnId: addOn.id },
      });
    }
  }
  const menus: [string, [string, string, number][]][] = [
    [
      "Breakfast",
      [
        [
          "Pavilion breakfast",
          "Eggs, toast, sausage, fruit, and tea or coffee",
          900,
        ],
        ["Mandazi & chai", "Fresh mandazi with Kenyan tea", 250],
        ["Pancakes", "With honey and seasonal fruit", 500],
        ["Omelette", "Three eggs with vegetables and toast", 450],
        ["Fruit bowl", "A selection of seasonal fruit", 350],
      ],
    ],
    [
      "Starters",
      [
        ["Soup of the day", "Served with bread", 400],
        ["Garden salad", "Seasonal leaves and house dressing", 500],
        ["Chicken wings", "Grilled wings with a house glaze", 650],
        ["Vegetable samosas", "Crisp pastries with vegetable filling", 350],
        ["Beef samosas", "Spiced beef in a crisp pastry", 400],
      ],
    ],
    [
      "Main dishes",
      [
        ["Nyama choma", "Grilled beef with kachumbari and ugali", 1200],
        ["Grilled tilapia", "With vegetables and your choice of side", 1150],
        ["Chicken curry", "With steamed rice", 1000],
        ["Vegetable curry", "Seasonal vegetables with rice", 700],
        ["Pavilion burger", "Beef patty, salad, and chips", 850],
      ],
    ],
    [
      "Sides & desserts",
      [
        ["Chips", "Freshly prepared", 250],
        ["Ugali", "A Kenyan staple", 200],
        ["Seasonal vegetables", "Simply prepared", 250],
        ["Chocolate cake", "A rich chocolate slice", 400],
        ["Ice cream", "Three scoops", 350],
      ],
    ],
    [
      "Drinks",
      [
        ["Kenyan tea", "Your choice of milk or black", 200],
        ["Coffee", "Freshly brewed", 250],
        ["Fresh juice", "Ask for today's selection", 300],
        ["Still water", "500 ml", 150],
        ["Passion mocktail", "Passion fruit, citrus, and soda", 400],
      ],
    ],
  ];
  for (const [index, [name, items]] of menus.entries()) {
    const category = await db.menuCategory.upsert({
      where: { name },
      update: {},
      create: { name, sortOrder: index },
    });
    for (const [sortOrder, [itemName, description, price]] of items.entries()) {
      await db.menuItem.upsert({
        where: { categoryId_name: { categoryId: category.id, name: itemName } },
        update: {},
        create: {
          categoryId: category.id,
          name: itemName,
          description,
          price,
          sortOrder,
        },
      });
    }
  }
  const settings = {
    delivery: {
      currency: "USD",
      deliveryFee: 200,
      minimumOrder: 0,
    },
    currency: {
      code: "USD",
      convertedFromKesRate: 133,
      convertedOn: "2026-12-08",
    },
    business: {
      name: "Mashariki Pavilion",
      email: "bookings@masharikipavilion.co.ke",
      phone: "",
      whatsapp: "",
      address: "Location details coming soon · Kenya",
      restaurantHours: "07:00–22:00",
      loungeHours: "Hours to be confirmed",
      checkInTime: "14:00",
      checkOutTime: "10:00",
      taxText: "All prices are inclusive of taxes.",
      mapEmbedUrl: "",
      socialLinks: {},
    },
    booking: {
      holdMinutes: 20,
      eventDepositPercent: 50,
      cancellationSummary:
        "Cancellation terms will be confirmed before bookings open.",
    },
    restaurant: { opensAt: "07:00", closesAt: "22:00", slotMinutes: 15 },
  };
  for (const [key, value] of Object.entries(settings))
    await db.setting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  if (process.env.SEED_ADMIN_EMAIL || process.env.SEED_ADMIN_PASSWORD) {
    const admin = z
      .object({ email: z.email(), password: z.string().min(12).max(72) })
      .parse({
        email: process.env.SEED_ADMIN_EMAIL,
        password: process.env.SEED_ADMIN_PASSWORD,
      });
    await db.adminUser.upsert({
      where: { email: admin.email.toLowerCase() },
      update: {},
      create: {
        email: admin.email.toLowerCase(),
        name: "Site administrator",
        passwordHash: await hash(admin.password, 12),
        role: "ADMIN",
      },
    });
  } else {
    console.info(
      "Admin seed skipped: supply SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create one.",
    );
  }
  console.info(
    "Seed complete: 4 room types, 12 rooms, 3 venues, 4 add-ons, 25 menu items, and settings. Existing content preserved.",
  );
}
seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
