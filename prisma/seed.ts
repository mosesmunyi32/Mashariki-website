import "dotenv/config";
import { hash } from "bcryptjs";
import { z } from "zod";
import { db } from "../src/lib/db";

async function seed() {
  // Create-only upserts make re-running the seed safe for staff edits.
  const roomTypes = [
    {
      slug: "standard-room",
      name: "Standard Room",
      description:
        "A welcoming retreat with warm natural textures, a comfortable double bed, and space to settle in at your own pace.",
      pricePerNight: 650000,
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
      pricePerNight: 950000,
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
      pricePerNight: 1500000,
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
      pricePerNight: 2200000,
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
      priceMorning: 5000000,
      priceAfternoon: 5000000,
      priceEvening: 6500000,
      priceFullDay: 12000000,
      images: ["/placeholder/garden-pavilion.jpg"],
    },
    {
      slug: "conference-hall",
      name: "Conference Hall",
      description:
        "A focused setting for meetings, workshops, and bringing people together.",
      capacityStanding: 120,
      capacitySeated: 80,
      priceMorning: 2500000,
      priceAfternoon: 2500000,
      priceEvening: 3000000,
      priceFullDay: 6000000,
      images: ["/placeholder/conference-hall.jpg"],
    },
    {
      slug: "lounge-private-area",
      name: "Lounge Private Area",
      description:
        "An intimate space for birthdays, private dinners, and easy conversation.",
      capacityStanding: 60,
      capacitySeated: 40,
      priceMorning: 1500000,
      priceAfternoon: 1500000,
      priceEvening: 2500000,
      priceFullDay: 4500000,
      images: ["/photos/celebration-terrace.jpg"],
    },
  ];
  const addons = [
    {
      name: "Catering buffet",
      description: "A buffet for each of your guests.",
      priceType: "PER_GUEST" as const,
      price: 150000,
    },
    {
      name: "PA system",
      description: "Sound for speeches and celebrations.",
      priceType: "FLAT" as const,
      price: 500000,
    },
    {
      name: "Projector & screen",
      description: "Presentation equipment for your event.",
      priceType: "FLAT" as const,
      price: 300000,
    },
    {
      name: "Basic décor",
      description: "A simple decorative setting.",
      priceType: "FLAT" as const,
      price: 1500000,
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
          120000,
        ],
        ["Mandazi & chai", "Fresh mandazi with Kenyan tea", 35000],
        ["Pancakes", "With honey and seasonal fruit", 65000],
        ["Omelette", "Three eggs with vegetables and toast", 60000],
        ["Fruit bowl", "A selection of seasonal fruit", 45000],
      ],
    ],
    [
      "Starters",
      [
        ["Soup of the day", "Served with bread", 50000],
        ["Garden salad", "Seasonal leaves and house dressing", 65000],
        ["Chicken wings", "Grilled wings with a house glaze", 85000],
        ["Vegetable samosas", "Crisp pastries with vegetable filling", 45000],
        ["Beef samosas", "Spiced beef in a crisp pastry", 50000],
      ],
    ],
    [
      "Main dishes",
      [
        ["Nyama choma", "Grilled beef with kachumbari and ugali", 160000],
        ["Grilled tilapia", "With vegetables and your choice of side", 150000],
        ["Chicken curry", "With steamed rice", 130000],
        ["Vegetable curry", "Seasonal vegetables with rice", 95000],
        ["Pavilion burger", "Beef patty, salad, and chips", 110000],
      ],
    ],
    [
      "Sides & desserts",
      [
        ["Chips", "Freshly prepared", 35000],
        ["Ugali", "A Kenyan staple", 25000],
        ["Seasonal vegetables", "Simply prepared", 35000],
        ["Chocolate cake", "A rich chocolate slice", 55000],
        ["Ice cream", "Three scoops", 45000],
      ],
    ],
    [
      "Drinks",
      [
        ["Kenyan tea", "Your choice of milk or black", 25000],
        ["Coffee", "Freshly brewed", 30000],
        ["Fresh juice", "Ask for today's selection", 40000],
        ["Still water", "500 ml", 20000],
        ["Passion mocktail", "Passion fruit, citrus, and soda", 55000],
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
      kesPerUsdHundredths: null,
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
