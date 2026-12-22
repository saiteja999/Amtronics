from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.models import Contact, Event, EventVendor, Vendor


def seed_if_empty(db: Session) -> None:
    if db.query(Event).count() or db.query(Vendor).count():
        return

    vendors = [
        Vendor(
            name="Saffron Table Catering",
            category="catering",
            contact_person="Meera Shah",
            email="meera@saffrontable.example",
            phone="+14165550101",
            services="Indian and fusion menus, live chaat, dessert stations",
            pricing_notes="From $38/guest, min 30 guests",
            rating=4.8,
            notes="Reliable for 50-80 guest parties",
            website="https://saffrontable.example",
        ),
        Vendor(
            name="Northlight Photo",
            category="photography",
            contact_person="Jon Hale",
            email="jon@northlight.example",
            phone="+14165550102",
            services="Event photography and same-week highlight reel",
            pricing_notes="$900 half day, $1500 full day",
            rating=4.6,
            website="https://northlight.example",
        ),
        Vendor(
            name="Bloom & Brass Decor",
            category="decoration",
            contact_person="Aisha Rahman",
            email="aisha@bloombrass.example",
            phone="+14165550103",
            services="Florals, tablescapes, stage styling",
            pricing_notes="Packages from $650",
            rating=4.7,
        ),
        Vendor(
            name="Harbor Room Venue",
            category="venue",
            contact_person="Luis Ortega",
            email="luis@harborroom.example",
            phone="+14165550104",
            services="Waterfront hall for 40-120 guests",
            pricing_notes="$1800 evening rental",
            rating=4.5,
        ),
        Vendor(
            name="Pulse DJ Collective",
            category="entertainment",
            contact_person="Nina Cole",
            email="nina@pulsedj.example",
            phone="+14165550105",
            services="DJ, MC, lighting for private parties",
            pricing_notes="$700 for 4 hours",
            rating=4.4,
        ),
    ]
    db.add_all(vendors)
    db.flush()

    contacts = [
        Contact(name="John Carter", email="john@example.com", phone="+14165550111"),
        Contact(name="Priya Nair", email="priya@example.com", phone="+14165550112"),
        Contact(name="Sam Ortiz", email="sam@example.com", phone="+14165550113"),
    ]
    db.add_all(contacts)

    midnight = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    birthday = Event(
        title="Aanya 30th birthday",
        description="Birthday dinner and dancing for 50 guests.",
        start_time=midnight + timedelta(days=2, hours=18),
        end_time=midnight + timedelta(days=2, hours=22),
        location="Harbor Room Venue",
        attendees="john@example.com, priya@example.com, sam@example.com",
        status="confirmed",
        calendar_sync_status="local",
    )
    standup = Event(
        title="Vendor coordination call",
        description="Confirm catering count and decor load-in.",
        start_time=midnight + timedelta(days=1, hours=15),
        end_time=midnight + timedelta(days=1, hours=16),
        location="Zoom",
        attendees="meera@saffrontable.example",
        status="draft",
    )
    db.add_all([birthday, standup])
    db.flush()
    db.add(EventVendor(event_id=birthday.id, vendor_id=vendors[0].id))
    db.add(EventVendor(event_id=birthday.id, vendor_id=vendors[2].id))
    db.add(EventVendor(event_id=birthday.id, vendor_id=vendors[3].id))
    db.commit()
