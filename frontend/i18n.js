"use strict";
(() => {
  const dictionaries = {
    en: {
      home: "Home",
      categories: "Categories",
      allCategories: "All categories",
      allProducts: "All products",
      search: "Search",
      searchHint: "Search for something you love…",
      flashSale: "Flash Sale",
      wishlist: "Wishlist",
      cart: "Cart",
      account: "My Account",
      accountMenu: "Account",
      signIn: "Sign In",
      signOut: "Sign Out",
      register: "Create account",
      adminSignIn: "Admin Sign In",
      orders: "My Orders",
      profile: "My Profile",
      support: "Support Center",
      helpSupport: "Help & Support",
      becomeSeller: "Become a Seller",
      welcome: "Welcome to BongoraBD",
      footerIntro: "A marketplace for everyday discoveries.",
      cod: "Cash on Delivery",
      customerCare: "Customer Care",
      howToBuy: "How to buy",
      faq: "Frequently Asked Questions",
      shippingPolicy: "Shipping Policy",
      returns: "Returns & Refunds",
      about: "About BongoraBD",
      privacy: "Privacy & Data",
      terms: "Terms & Policies",
      stayConnected: "Stay connected",
      contact: "Contact support",
      paymentNotice: "Only Cash on Delivery is currently available.",
      footerTrust: "Discover thoughtfully. Shop with confidence.",
      newsletterPreviewTitle: "Newsletter preview",
      newsletterPreviewDisclosure:
        "Newsletter signup is currently in preview mode; no emails are collected, stored, or sent.",
      newsletterPreviewRetention: "Retention period: 0 days (no data stored).",
      editCover: "Edit cover",
      editProfile: "Edit profile",
      yourSpace: "Your own corner of BongoraBD.",
      overview: "Overview",
      reviews: "Reviews",
      addresses: "Address Book",
      settings: "Settings",
      privateAccount: "PRIVATE ACCOUNT",
      accountDetails: "Account details",
      profilePrivacy:
        "Your contact and delivery details are visible only to you and authorized order staff.",
      security: "Account security",
      needHelp: "Need a hand?",
      helpIntro: "Our support inbox keeps your conversations in one place.",
      addPhone: "Add your phone number",
      welcomeBack: "Welcome back",
      profileIntro:
        "Manage your purchases, save new discoveries and keep delivery details ready.",
      trackOrders: "Track orders",
      trackHint: "See delivery updates",
      wishlistHint: "Your saved discoveries",
      supportHint: "Messages and help",
      securityHint: "Keep your account protected",
      finance: "Financial Management",
      financeIntro:
        "A clear view of collections, commissions, refunds and payouts.",
      dashboard: "Dashboard",
      messages: "Messages & Support",
      inboxIntro:
        "Your conversations, order questions and support requests in one place.",
      newConversation: "New conversation",
      sellerChat: "Message a seller",
      inbox: "Inbox",
      chooseConversation: "Choose a conversation",
      send: "Send",
      inboxPrivacy:
        "Conversations are private. Messages refresh while this page is open.",
      loading: "Loading…",
      confirm: "Confirm",
      cancel: "Cancel",
      placed: "Placed",
      processing: "Processing",
      shipped: "Shipped",
      delivered: "Delivered",
      cancelled: "Cancelled",
      save: "Save",
      saveProfile: "Save profile",
      fullName: "Full name",
      phone: "Phone",
      email: "Email",
      password: "Password",
      address: "Address",
      insideDhaka: "Inside Dhaka",
      outsideDhaka: "Outside Dhaka",
      addAddress: "Add address",
      edit: "Edit",
      delete: "Delete",
      previous: "Previous",
      next: "Next",
      searchOrders: "Search orders",
      applyFilters: "Apply filters",
      reset: "Reset",
      viewDetails: "View details",
      newArrivals: "New arrivals",
      forYou: "Just For You",
      bestSellers: "Best sellers",
      bestSellersIntro: "Popular products from completed orders.",
      customerStories: "Customer stories",
      customerStoriesIntro: "Thoughts from verified purchases.",
      verifiedPurchase: "Verified purchase",
      exploreCategories: "Explore categories",
      shopAll: "Shop all products →",
      discover: "Discover something new, from people closer to home.",
      heroDesc:
        "Products, stories and ambition from creative entrepreneurs, all in one place.",
      heroEyebrow: "Premium brands",
      heroButton: "Explore products ↗",
      shopNow: "SHOP NOW",
      announcement: "A new marketplace for Bangladesh’s entrepreneurs",
      categoryTitle: "Find your next favourite category",
      notFoundTitle: "This page wandered off.",
      notFoundDescription:
        "The link may be incorrect or the page may have moved. Let's get you back to browsing.",
      backShopping: "← Continue shopping",
      bagTitle: "Make those favourites yours",
      bagIntro: "Review your bag, add an address and confirm the total.",
      delivery: "Delivery",
      recheckCart: "↻ Refresh cart",
      shoppingBag: "Your shopping bag",
      cartLoading: "Loading your cart…",
      variantNote:
        "Each size and colour is a separate selection. Check your choices before ordering.",
      deliverWhere: "Where should we deliver?",
      deliveryInstruction:
        "Enter a valid phone number and complete delivery address.",
      yourName: "Your name",
      mobileNumber: "Mobile number",
      deliveryAddress: "Delivery address",
      addressHint: "House / flat, road, area and district",
      deliveryArea: "Delivery area",
      paymentMethod: "Payment method",
      orderSummary: "Order summary",
      summaryIntro: "Your favourites, at a glance.",
      subtotal: "Merchandise subtotal",
      shipping: "Delivery charge",
      grandTotal: "Total to pay",
      includingShipping: "Including delivery",
      checking: "Checking…",
      noOnlinePayment: "Online payments are not currently accepted.",
      placeOrder: "Confirm order",
      confirmNext:
        "You can check your name, phone and address again before submitting.",
      developmentNotice: "Development preview",
      developmentCheckout:
        "Development COD checkout. Use test purchases until launch approval. Shipping uses the configured marketplace rates.",
      emptyBagTitle: "Your bag is waiting for a new favourite",
      emptyBagBody: "Nothing here yet. Find something you love.",
      notVerified: "Not verified",
      standard: "Standard",
      selectVariant: "Choose a variant",
      cartSignIn: "Sign in with a customer account to place an order.",
      searchConversations: "Search conversations",
      writeMessage: "Write a message…",
      noConversations: "No conversations yet.",
      searchOrderHint: "Order ID, product or buyer",
      allStatuses: "All statuses",
      from: "From",
      to: "To",
      status: "Status",
      customer: "Customer",
      amount: "Amount",
      actions: "Actions",
      salesValue: "Sales value",
      collectedCOD: "Collected COD",
      pendingCOD: "Pending COD",
      refundsPosted: "Refunds posted",
      netCommission: "Net commission",
      sellerNet: "Seller net",
      payoutRequests: "Payout requests",
      sellerBalances: "Seller balances",
      reference: "Reference",
      noOrders: "No orders yet.",
      signInRequired: "Sign in required",
      authIntro: "Welcome back to your favourite marketplace.",
      authExperience: "A simple, thoughtful and fast shopping experience.",
      browseProducts: "Find your favourites",
      purchaseDetails: "View your orders and purchases",
      customerSignIn: "Sign in to your customer account",
      newCustomer: "New here?",
      signUp: "Sign Up",
      fashion: "Fashion & Clothing",
      electronics: "Electronics",
      homeLiving: "Home & Living",
      beauty: "Beauty & Personal Care",
      groceries: "Groceries",
      sports: "Sports & Outdoors",
      books: "Books & Stationery",
      baby: "Baby & Kids",
      automotive: "Automotive",
      health: "Health & Wellness",
      jewelry: "Jewelry & Accessories",
      pets: "Pet Supplies",
      pro0: "Business profile",
      pro1: "Marketplace control",
      pro2: "My business profile",
      pro3: "Seller & order overview",
      pro4: "Notices",
      pro5: "Operations & security",
      pro6: "Seller performance & commission",
      pro7: "Order progress by seller",
      pro8: "Product sectors",
      pro9: "Commission payment history",
      pro10: "Record payment",
      pro11: "Reverse incorrect entry",
      pro12: "Reversed",
      pro13: "Operations queue",
      pro14: "Low stock products & variants",
      pro15: "Support & return triage",
      pro16: "Assign / priority",
      pro17: "Inspect returned stock",
      pro18: "My active sessions",
      pro19: "Revoke",
      pro20: "Backup monitoring",
      pro21: "Admin two-factor authentication",
      pro22: "Set up authenticator",
      pro23: "Disable MFA",
      pro24: "Audit history",
      pro25: "Seller notices",
      pro26: "Send notice",
      pro27: "Mark as read",
      pro28: "Unread",
      pro29: "Current password",
      pro30: "Generate setup secret",
      pro31: "Current authenticator code",
      pro32: "Enable MFA",
      pro33: "View public store",
      pro34: "Edit store details",
      pro35: "Change banner",
      pro36: "Official rate",
      pro37: "Commission outstanding",
      pro38: "Commission earned",
      pro39: "Withheld",
      pro40: "Paid separately",
      pro41: "Due / credit",
      pro42: "Statement",
      pro43: "Order / payment reference",
      pro44: "Priority",
      pro45: "Agent",
      pro46: "Unassigned",
      pro47: "Return inspection recorded",
      saveWishlist: "Save to wishlist",
      savedWishlist: "Saved to wishlist",
      wishlistIntro: "Your saved products. Tap the heart to remove an item.",
      emptyWishlist:
        "No saved products yet. Tap a product heart to save it here.",
      continueShopping: "Continue shopping",
      viewProduct: "View product",
      polish0: "Menu",
      polish1: "Close menu ×",
      polish2: "Apply filters",
      polish3: "Search this page",
      polish4: "Product or seller",
      polish5: "Minimum price (BDT)",
      polish6: "Maximum price (BDT)",
      polish7: "Sort by",
      polish8: "Newest first",
      polish9: "Price: low to high",
      polish10: "Price: high to low",
      polish11: "In stock only",
      polish12: "Dashboard",
      polish13: "Users",
      polish14: "Categories",
      polish15: "Finance",
      polish16: "Customer reviews",
      polish17: "Product reviews",
      polish18: "Seller reviews",
      polish19: "Your experience",
      polish20: "Submit review",
      polish21: "Status history",
      polish22: "Cancel item",
      polish23: "Get order help",
      polish24: "Return or get help",
      polish25: "Download invoice",
      polish26: "Order total",
      polish27: "Merchandise",
      polish28: "How updates work",
      polish29: "Full name",
      polish30: "Email",
      polish31: "Confirm password",
      polish32: "Your full name",
      polish33: "Store name",
      polish34: "Contact phone",
      polish35: "Product category",
      polish36: "About your store",
      polish37: "Create your account",
      polish38: "Apply to become a seller",
      polish39: "Inside Dhaka",
      polish40: "Outside Dhaka",
      ordersColumn: "Orders",
      local021_0: "Customer & seller access",
      local021_1: "Search accounts",
      local021_2: "Role",
      local021_3: "All customer/seller roles",
      local021_4: "Pending seller",
      local021_5: "Account active",
      local021_6: "Reason for this change",
      local021_7: "Save account state",
      local021_8: "Active",
      local021_9: "Suspended",
      local021_10: "Security observations",
      local021_11: "Refresh observations",
      local021_12: "Controls and backup status",
      local021_13: "SEO execution tools",
      local021_14: "Bounded catalogue audit",
      local021_15: "Continue after product ID",
      local021_16: "Run catalogue audit",
      local021_17: "Refresh audits",
      local021_18: "Content publication approvals",
      local021_19: "Category SEO Studio",
      local021_20: "Search categories",
      local021_21: "Merchant product feed",
      local021_22: "Feed page",
      local021_23: "Open product feed XML",
      local021_24: "Confirm your identity",
      local021_25: "Confirm identity",
      local021_26: "Authenticator / recovery code (if enabled)",
      local021_27: "Approve & publish",
      local021_28: "First-party campaign outcomes",
      local021_29: "No matching recorded events.",
      staff019_0: "Team & employees",
      staff019_1: "My profile",
      staff019_2: "Employees",
      staff019_3: "Create employee",
      staff019_4: "Create employee account",
      staff019_5: "Work email",
      staff019_6: "Temporary password",
      staff019_7: "Job title",
      staff019_8: "Department",
      staff019_9: "Staff role",
      staff019_10: "Manage access",
      staff019_11: "Save access",
      staff019_12: "Access history",
      staff019_13: "Staff access history",
      staff019_14: "Private staff account",
      staff019_15: "Seller applications",
      staff019_16: "Seller notices",
      staff019_17: "Store change requests",
      staff019_18: "Request store changes",
      staff019_19: "Approve changes",
      staff019_20: "Reject request",
      staff019_21: "Withdraw request",
      staff019_22: "Review note",
      staff019_23: "Current at submission",
      staff019_24: "Requested details",
      staff019_25: "Seller’s reason",
      staff019_26: "No matching change requests.",
      staff019_27: "Reset password",
      staff019_28: "Revoke sessions",
      security020_0: "Active sessions",
      security020_1: "Refresh sessions",
      security020_2: "Sign out all devices",
      security020_3: "Sign out this session",
      security020_4: "Account recovery",
      security020_5: "Request recovery",
      security020_6: "Use recovery token",
      security020_7: "One-time token",
      security020_8: "Confirm password",
      security020_9: "New password",
      security020_10: "Refresh requests",
      security020_11: "Issue one-time token",
      security020_12: "Current administrator password",
      security020_13: "Authenticator protection",
      security020_14: "Set up authenticator",
      security020_15: "Enable MFA",
      security020_16: "Disable MFA",
      phrase_87d82c046732: "Not Connected",
      phrase_d75f056b1bbf: "Apply filter",
      phrase_06102df260c1: "Approval thresholds",
      phrase_4dbf9621603d: "Approved internal links",
      phrase_54885722be88: "Approved product ID",
      phrase_acbef355af2e: "Approved, awaiting execution",
      phrase_c0497ecd9816: "Attach image privately",
      phrase_545c02357695: "Audience",
      phrase_322eeecc352d: "Authenticator or recovery code",
      phrase_b8057ba66ecd: "Bulk product import",
      phrase_5d778a6e7721: "CSV or XLSX file",
      phrase_1b9523e98d40: "Campaign draft",
      phrase_fa95f90845f7: "Campaign studio",
      phrase_29d189aec92e: "Catalogue keyword ideas",
      phrase_3f9c991f63a9: "Change password",
      phrase_22e56ba5f355: "Checking access…",
      phrase_9a9ba03be21c:
        "Confirm to stop marketing messages. Your orders and product-alert preferences will stay intact.",
      phrase_21a1e536966a: "Confirm unsubscribe",
      phrase_81a8cf735094: "Create a store staff account",
      phrase_27cf50d3a93f: "Create pending products",
      phrase_e69010c67def: "Create store staff",
      phrase_416fb1c6806d: "Current password to sign out all devices",
      phrase_37155be187ab: "Customer conversations",
      phrase_f5955fbac348: "Customers who opted into marketing",
      phrase_5a44489a758d: "Document image",
      phrase_8cc4ecd48976: "Download XLSX template",
      phrase_6955141184ef:
        "Each person gets a separate account. Assign only necessary permissions. Email delivery is Not Connected; share the temporary credentials privately. Staff must change the temporary password.",
      phrase_e924bccbd69a:
        "Enter your current password. All sessions will be signed out after changing it.",
      phrase_3aa8b683ebf3: "Executed",
      phrase_107586f9fee5: "Financial approvals",
      phrase_eb7a29695612: "Local technical SEO audit",
      phrase_479d562e0bdc:
        "Marketing opt-in + consenting cart-view follow-up signal",
      phrase_2c3b90fbe9f0: "My staff profile",
      phrase_1f2c17331a73: "New draft",
      phrase_deb54cdd6f27: "New password (8+ characters)",
      phrase_96634b2254b3: "Open a verification case",
      phrase_30123337098c: "Open store support inbox",
      phrase_aba72a43330c: "Optional profile photo",
      phrase_4d36ae50fdb7: "Optional shopping analytics",
      phrase_0c2ca60de1d9: "Allow optional shopping analytics",
      phrase_6aa14c7c107e: "Password, sessions & authenticator",
      phrase_25744eedda4d: "Payout threshold (BDT)",
      phrase_f1c45f3f1314: "Pending review",
      phrase_019f8a0c16d4: "Plain-text message",
      phrase_a6dbba69e3e5: "Prepare after (your local time)",
      phrase_0917e4f76d41: "Private documents",
      phrase_9594042fbf54: "Private image attachments",
      phrase_a5e60feae91e: "Propose internal link",
      phrase_05b30badd5ae: "Published article ID",
      phrase_f70e5f1d7668: "Refresh catalogue ideas",
      phrase_088a1eecbab0: "Refresh technical audits",
      phrase_1dd15829be1d: "Refund threshold (BDT)",
      phrase_aea4a04a8042: "Rejected",
      phrase_e2591c1ff92a: "Return to BongoraBD",
      phrase_39eab87cf8df:
        "Review up to 100 active sessions. Older sessions may have no device information.",
      phrase_30b9f8cb81c3: "Run local technical audit",
      phrase_035a4035d71e: "Save analytics preference",
      phrase_f5e3490cee10: "Save campaign draft",
      phrase_57ee14ce1425: "Save policy",
      phrase_dfacc4a741a1: "Seller verification cases",
      phrase_517c378249d5: "Staff role",
      phrase_20bc96ab32c2: "Store access history",
      phrase_0721c3630e12: "Store catalogue",
      phrase_ac7ad959da40: "Store orders",
      phrase_93ce4598c4bb: "Store team",
      phrase_68971283841a: "Subject",
      phrase_b20862a1a937: "Temporary password",
      phrase_7e8cd2056da7: "Title",
      phrase_8f36b46ae841: "Unsubscribe from marketing",
      phrase_fe45b4014135: "Update password",
      phrase_5888286dd283:
        "Use an authenticator app. Save recovery codes privately before enabling production enforcement.",
      phrase_b7dfc666c54f: "Useful link label",
      phrase_921b2401b795: "Validate and preview",
      phrase_7859b8370e78:
        "Variables: {name}, {unsubscribe_url}. An unsubscribe link is always included.",
      phrase_2ae179f59406: "← Account overview",
      phrase_e131126e5d5f: "← Business profile",
      phrase_518e6b2e16ff: "← Financial management",
      phrase_f4ce0856bd6c: "← SEO & Marketing",
      phrase_b3689a4f3111: "← Seller workspace",
      phrase_595b066a8838: "Remove attachment",
      phrase_40447e4493fb: "Submit for review",
      phrase_d926f500d0e1: "Approve documents",
      phrase_cf689a33e899: "Reject documents",
      phrase_2b72a8889206: "View / attach private documents",
      phrase_046bf9bffb47: "Review reason",
      phrase_06de214a3c38: "Submission reason",
      phrase_d7758027f27f: "Approve operation",
      phrase_b55d52ebe8c3: "Reject operation",
      phrase_f7844e9f7073: "Execute approved operation",
      phrase_9b4dc3fab4f5: "Open financial approvals",
      phrase_7f5ac4f02d70: "Private attachments",
      phrase_0dca437642f6: "Save access and revoke sessions",
      phrase_97d40ebd9490: "Store permissions",
      phrase_b7f8f81b2536: "Edit in Product Studio",
      phrase_0add49b7da1e: "Create product",
      phrase_73c5e0548139: "Prepare up to 100 local drafts",
      phrase_5ca6d381a081: "Prepare next batch",
      phrase_b515d94c0548: "View local draft outbox",
      phrase_0dc6449f9017: "Download draft .eml",
      phrase_057963a52bf3: "Previous drafts",
      phrase_fde28db536f1: "Next drafts",
      phrase_891c935481e9: "Approve campaign",
      phrase_33741dfb7b3d: "Add to keyword workspace",
      phrase_6034f5446976: "Approve internal link",
      phrase_42a500cde1ed: "Reject internal link",
      phrase_270018e6a0ad: "Withdraw internal link",
      phrase_4ab0840047d2: "Cancel technical audit",
      phrase_853463d89920: "Explore related products",
      phrase_bcde6da5321e: "Read-only financial access",
      phrase_255346f25669: "Sign in required",
      phrase_cc11d415d932: "Access denied",
      phrase_5b2d38b2fb1e: "Password is incorrect",
      phrase_6958aed8d429: "Current password is incorrect",
      phrase_2d4fdc4d22df: "Use a password of 8–128 characters",
      phrase_35fcf2912905:
        "Choose a less common password; this password is in the offline weak/compromised-password blocklist",
      phrase_84fc8094989a: "Your unsubscribe request has been processed.",
      phrase_26dfa692f80e: "No private attachments yet.",
      phrase_b487625f39fb: "No matching approval requests.",
      phrase_741353809429: "Store staff workspace",
      phrase_6892a830c4a0: "Verification documents",
      phrase_98b989ea736e: "Store staff & permissions",
      phrase_0aaba2a1edfe: "Seller verification documents",
      phrase_d0a1c971ce6f:
        "Documents are private. Only authorized participants can download them. Use a static PNG, JPEG or WebP image under 1 MB. PDF, office and executable files are not accepted. Malware scanner:",
      phrase_1cafcddad5d9: "; images are decoded and re-encoded.",
      phrase_33c4222df714:
        "Large refunds and payouts require a different authorized reviewer. Approval alone does not move money: the original requester must execute the unchanged operation. Payment providers remain Not Connected.",
      phrase_0315e4ad92d2:
        "Import up to 100 CSV/XLSX rows, under 1 MB. Download the template, replace sample values and use a visible approved category. Repeat product_key for variants and provide a unique SKU per variant. Formulas, macros and external links are rejected. Existing products are never overwritten; new products stay pending for review. Add images separately in Product Studio.",
      phrase_2250337c4995:
        "Plan consent-based campaigns, obtain Admin approval and prepare local draft messages. Email provider:",
      phrase_62894d3c2a55:
        ". Nothing is sent. Cart follow-up uses consented cart-view signals, which do not prove that a cart contained items.",
      phrase_b54e5c6cc080:
        "Checks up to 20 fixed public pages on this application only: server-rendered title, description, canonical, heading, image alt attributes and structured-data JSON. No external crawling or Google ranking data.",
      phrase_31cccf30f948:
        "Checks up to 2,000 approved products per background job in batches of 100. Reports missing local images, short descriptions and missing explicit image alt text. This is not a remote crawl or a Core Web Vitals measurement.",
      phrase_08d3bd54eed2:
        "Write drafts using Content planner in the workspace. Primary Admin approves publication. Published text is a separate snapshot; later draft edits stay private until approved again.",
      phrase_bf52609d47fd:
        "Set category titles and descriptions. Empty fields use automatic category metadata. Saving never changes category visibility or products. Primary Admin can restore a prior version.",
      phrase_b1c37cdba447:
        ". XML uses approved products, current variant prices, real flash discounts and availability. Product conditions, identifiers, shipping, tax and eligibility need owner review before connection.",
      phrase_a22c423c9d69:
        "Local wording suggestions from approved product names and short descriptions. Counts are catalogue matches, not Google search volume. Potential duplicate descriptions need human review.",
      phrase_c1d738da2628:
        "Propose a relevant product link for a published Journal article. Primary Admin approves publication. Links stop appearing automatically when the target product becomes unavailable.",
      phrase_2bb89670e9c1:
        "Off by default. Allow first-party product/cart views and campaign attribution for your signed-in purchases. No advertising cookies, external sharing, form values or full URLs are collected. Events and attribution links have a 90-day retention policy; withdraw to delete your derived analytics. Orders and financial records stay intact.",
      phrase_4b298e3e1438: "01 · Product details",
      phrase_8778b3c6e20f: "02 · Image gallery",
      phrase_9ffa7ef5f87b: "03 · Variants & stock",
      phrase_00aafa7174bc: "04 · Preview",
      phrase_68e0ccf31452:
        "Add a helpful name, choose the category and describe your product.",
      phrase_f7e5d8bcb3e2:
        "Admin approval is required before the new subcategory becomes selectable.",
      phrase_3305985eb1d2: "Approved Products",
      phrase_f2fe150c7f30: "Pending Products",
      phrase_fa77eec86851: "Rejected Products",
      phrase_d152e27e95d7: "Pending Sellers",
      phrase_1a36256cc4c8: "Seller List",
      phrase_54511d403044: "Website Management",
      phrase_f5446bbff73b: "Orders (COD)",
      phrase_c776b75228cb: "Support Inbox",
      phrase_b73ac48bfaf7: "Subcategory Approvals ↗",
      phrase_1a758f28639d: "Base price (৳)",
      phrase_4a4cd386bc4f: "Base stock",
      phrase_d667afa2a558: "Basic listing",
      phrase_8b1f5be67a24: "Business Profile & Notices",
      phrase_3e718c330554: "Cash on Delivery (COD)",
      phrase_d0cb80958df3: "Choose a main category first",
      phrase_c5cd09044af1: "Clear local draft",
      phrase_6b73191a0a4b: "Color",
      phrase_48346ee89927: "Commission statements & receipts",
      phrase_aeb26b791f5c: "Continue to variants →",
      phrase_660a63964b97:
        "Create a clear listing with product details, photos and variants in one workspace.",
      phrase_b9438b98b37a: "Create your product",
      phrase_d704ebf5d979: "Draft listing preview",
      phrase_47bfd1dafcd6: "Draft not saved yet",
      phrase_fb6e7e6bdc65: "Export Inventory CSV",
      phrase_5b523f7bd845: "Finish · Go to seller dashboard ✓",
      phrase_d327b507389f: "Full Details",
      phrase_37ab0c4fffd2: "Full description",
      phrase_d2881c59768c: "Listing Quality",
      phrase_528e21223936: "Loading categories…",
      phrase_47d2a515ef2f: "Loading...",
      phrase_0e60f3c0d15a: "Main Category",
      phrase_e23121f53291: "Marketplace ↗",
      phrase_04d7b4833927: "Messages",
      phrase_5e2c614c23f0: "Model",
      phrase_4d34841750cf: "My Store Profile",
      phrase_dcd1d5223f73: "Name",
      phrase_19a58710832b: "Notification preferences",
      phrase_a8df76a19063: "Notifications & preferences",
      phrase_fb9ef894175c: "Product",
      phrase_eacc12959e04: "Product Card",
      phrase_31e5c34f015c: "Product Studio",
      phrase_06b7aa5d7c3f: "Product gallery",
      phrase_32593214650f: "Product information",
      phrase_bfa93eb4d4fe: "Product name",
      phrase_32d6f8eda941: "Product preview",
      phrase_2f075b383954: "Profile & Business",
      phrase_b49dc0a400ca: "Proposed subcategory",
      phrase_4c50d2a43861: "Recent Security & Admin Events",
      phrase_0e9161011702: "Refresh",
      phrase_2351ee992626: "Registered",
      phrase_17b48dc38767: "Remove all variants",
      phrase_996e36a72c89: "Review moderation",
      phrase_067fe0ed9f3b: "Save details & continue →",
      phrase_089e57e38f93: "Save preferences",
      phrase_5219ee374cbb: "Save variants",
      phrase_0721d1ca4aff: "Save variants & finish ✓",
      phrase_d188ca78be54: "Search requests",
      phrase_01498fa31d5a: "Seller",
      phrase_728359b7304e: "Seller Workspace",
      phrase_fa677ffd1395: "Seller dashboard ↗",
      phrase_3966b713197e: "Send for admin approval",
      phrase_d3cbb47ab9e3:
        "Set a SKU, price and stock for each size, colour or model. Products without variants use the base price and stock.",
      phrase_d00aae6b7fbf: "Shop",
      phrase_3578a2b68b77: "Short description (up to 200 characters)",
      phrase_1af851907331: "Size",
      phrase_c122ad321cbd: "Staff tools",
      phrase_d5cade7ef319: "Stock",
      phrase_404bfce89416:
        "Stock for products with variants is calculated from their available variant stocks.",
      phrase_1ed5181e0d78: "Store approvals",
      phrase_f44f9a8ccdcf: "Subcategory",
      phrase_7d33cc2ab666: "Understand your balances",
      phrase_3ff23fcc6044:
        "Unsaved variant changes will not be published until you save them.",
      phrase_ad72972fa929: "Up to 8 photos",
      phrase_22e2bada8f1c: "Updates",
      phrase_c8025eab6c48: "Updates instantly",
      phrase_60b76225cafc:
        "Use PNG, JPEG or WebP up to 1 MB. Choose the main product image.",
      phrase_9778ee89b75b: "User Management & Support",
      phrase_312c62eb01c2: "User Support",
      phrase_8ea136a2063d: "Variants & inventory",
      phrase_3e596f09b1f8: "Verified owner-assisted requests",
      phrase_a63733961b0c: "Watched products",
      phrase_aceb696a04c1: "← Back",
      phrase_d45f6f5d586c: "← Edit variants",
      phrase_a04d3b26e64d: "← Gallery",
      phrase_daedd7ed1297: "← Seller Dashboard",
      phrase_a2a0a841f2e9: "← Sign in",
      phrase_ddc11d340c76: "↗ Visit Marketplace",
      phrase_8c0bb84ce9f6: "↪ Sign Out",
      phrase_b668e10191c1: "◉ Live Customer Preview",
      phrase_534102863580: "＋ Add product photos",
      phrase_39bde7edeba2: "＋ Add variant",
      phrase_e11ad2f27206: "＋ Request a new subcategory",
      phrase_2687f86ed678: "approved",
      phrase_62a2fed3d6e0: "pending",
      phrase_fd60c459d03b: "withdrawn",
      phrase_c6a91ee7f93b: "requested",
      phrase_268ad70eb5bc: "paid",
      phrase_7743ce348d92: "draft",
      phrase_d36be6494248: "queued",
      phrase_dd9e881230eb: "archived",
      phrase_a4c3ed04a95a: "done",
      phrase_a7a9dc5bcf71: "paused",
      facetToggle: "Filter & sort",
      facetBrand: "Brand",
      facetColour: "Colour",
      facetSize: "Size",
      facetAll: "All",
      exploreMenu: "Explore BongoraBD",
      menuOpen: "Open menu",
      menuClose: "Close menu",
      announcementClose: "Dismiss announcement",
      browsePrice: "Browse by price",
      imageDescription: "Image description",
      slugLabel: "URL slug",
      seoSave: "Save SEO details",
      metaTemplates: "Metadata templates",
      metaAutomatic: "Automatic product metadata",
      phrase_91d16839d1de:
        "COD collections record money actually received. Refunds reverse recorded proceeds. Commission is calculated from each order's saved rate. Available balance also accounts for approved or requested payouts and any commission credit.",
      phrase_f54fb30e1b67:
        "Date filters use order placement dates. Seller balances and payout reservations are all-time. Recording a payment does not transfer money.",
      phrase_fc731f277a77:
        "Email delivery: Not Connected. Request recovery, then contact support to verify ownership. An authorized administrator can provide a short-lived token privately.",
      phrase_86224c67be3d:
        "Only issue a token after verifying the requester owns the account. No email will be sent. Tokens expire in 15 minutes and can be used once.",
      phrase_6fbe29fe07a5:
        "Choose Product or Seller and enter its ID to view reviews. Review actions are recorded; remove feedback only when moderation is justified.",
      phrase_43102c45569a:
        "Names, categories and descriptions stay unchanged until a request is approved.",
      phrase_985f6b645f7b: "Passwords and password hashes are never displayed.",
      phrase_e6065f5a58ea:
        "Preview the customer view. New or changed products need marketplace approval before publication.",
      phrase_bf000421aeb3: "Confirm new password",
      phrase_dd02f0d0cb1d: "Admin dashboard",
      phrase_b59e0c1cc1e1: "Back to dashboard",
      phrase_bde6272d2246: "Active session",
      phrase_449995c4fe8f: "Actor",
      phrase_78f133afd3ec: "All roles",
      phrase_c1c224b03cd9: "Admin",
      phrase_799a7bf781a8: "Checking staff access…",
      phrase_4e1f49a9c8ae: "Event",
      phrase_6e62d58de876: "Find customer feedback",
      phrase_181da0fbfccf:
        "In-site price and stock alerts for watched products",
      phrase_e1abc4697257: "Marketing opt-in (email provider Not Connected)",
      phrase_f7b6d3f3fc32: "Price ৳",
      phrase_33b93476cf59: "Time",
      phrase_978354db0c00: "Target",
      phrase_32a09089e438: "Target ID",
      phrase_3843971dcfde: "ID",
      phrase_8bbcdf8b054d: "Refresh sessions",
      phrase_6007acbe30b2: "Approve",
      phrase_ab604a360777: "Reject",
      phrase_45989de49fb7: "Details",
      phrase_dcc839a4015c: "View",
      phrase_fd294f8ad383: "Product details",
      phrase_b1e9231b0b35: "Product changes may require approval.",
      phrase_c77e9312dd36: "Preview →",
      phrase_5986361862d6: "Products read",
      phrase_8639039dfdf6: "Products manage",
      phrase_0345c9204d24: "Orders read",
      phrase_3f9d214d3603: "Orders manage",
      phrase_c8ea96c816c3: "Private attachment access denied",
      phrase_90f2da7e0f9e: "Private document access denied",
      phrase_050d3c753142: "A different person must review this request",
      phrase_91e9e8418ebf:
        "Campaign draft saved; primary Admin approval required.",
      phrase_1488679cde77: "Approved campaign required",
      phrase_709c6ae0f656: "Choose CSV or XLSX",
      phrase_f868f26abb73: "Formulas are not accepted; paste values only",
      phrase_d6486f2cea82: "Private image attached",
      phrase_d6176c620351: "Private attachment removed",
      phrase_884a598a7026: "Store staff updated; sessions revoked",
      phrase_ec6ed1657abc: "Staff profile saved",
      phrase_c807e0913ab0:
        "Open your wishlist to watch products. Alerts use the lowest active variant price and current flash discounts; individual variants may differ.",
      phrase_891891005d28: "Admin Sign In →",
      phrase_08fb342f4708: "Admin dashboard ↗",
      phrase_10834f5016f3:
        "Admin-approved products only. Add products to cart and checkout with Cash on Delivery.",
      phrase_e77fea936d3e: "Already have an account?",
      phrase_599b326005d0: "Apply here",
      phrase_8ac2f53c3adb: "Apply to Become a Seller →",
      phrase_39bfc5f8a114:
        "Approve or reject proposed subcategories. Existing categories are never deleted.",
      phrase_95cffaee38e7: "Browse approved products →",
      phrase_2285c38253b5: "Browse help topics",
      phrase_b0b2cc1cdd86:
        "Build your store and reach customers across Bangladesh.",
      phrase_292c06f0045a: "Category",
      phrase_047980b7f17d: "Checking setup status...",
      phrase_14c3361334e9: "Checking your application…",
      phrase_42d2f266dffd: "Choose a category",
      phrase_198a02408408: "Create Customer Account →",
      phrase_138548be2406: "Create First Admin →",
      phrase_7534f6387507: "Discover products from independent local sellers.",
      phrase_660d8c041455: "Explore the marketplace",
      phrase_21593159c99f: "Find your next favourite.",
      phrase_b2ae3618f742: "First-Time Admin Setup",
      phrase_7952a428f257: "Forgot password? Account recovery",
      phrase_377688e6394a: "Free customer account",
      phrase_9e3391e9bf07: "Homepage",
      phrase_2acd4e1ad50b:
        "I understand my seller account requires marketplace approval.",
      phrase_c8685a66186c: "I understand this is a development preview.",
      phrase_ae9dd8acedcc: "List products and start selling",
      phrase_82bb31f5587b: "Loading account...",
      phrase_9a96bde298d6:
        "Local observations for the primary administrator. External email/SMS alerts: Not Connected.",
      phrase_d7a0a20d5060:
        "Manage your approved store, or check your pending application.",
      phrase_2006c8345e85: "Marketplace verification and approval",
      phrase_d5a6774306ed: "Message seller",
      phrase_97faa6202538: "Need help with an order?",
      phrase_8580dd429178: "New seller?",
      phrase_d15efa178cf6: "Newest",
      phrase_5aaf7697e45a: "No customer account is required. Already a seller?",
      phrase_9507f24c9f91:
        "Open your orders to find the item and start an order-linked support request.",
      phrase_268549a4aafc: "Password (at least 8 characters)",
      phrase_d696a35bdd18: "Profile",
      phrase_442c4b893915: "Refresh status",
      phrase_c65cb6b210b9: "Search products",
      phrase_ddba994a29c8: "Search, save and shop",
      phrase_714b3c5bf5e4: "Seller Email",
      phrase_b7d12d230d97: "Seller Password",
      phrase_3db3abc4a70f: "Seller Sign In",
      phrase_60ca6fbdd73a: "Seller Sign In →",
      phrase_3e6342807b18: "Seller Subcategory Requests",
      phrase_c9d3d2f3d829: "Setup Key",
      phrase_04d9496ed52d: "Sign In →",
      phrase_bec69036aa27: "Sort",
      phrase_55f958318f6c: "Submit your application",
      phrase_64ad04eeb847:
        "The marketplace team reviews seller applications before activating stores. Your Seller Dashboard becomes available after approval. Refresh this page after a decision to see the latest status.",
      phrase_e03bccd42b84: "Track orders and share reviews",
      phrase_c72895ba705e: "What happens next?",
      phrase_a54eaca0402d:
        "Your application will be reviewed before your store is activated.",
      phrase_2b28f30d3958: "Your next chapter in business.",
      phrase_8d0e28e3d5dc: "Your store application",
      phrase_1e865a5a6da9: "← Admin Dashboard",
      phrase_dd92a5efb8a8: "← Home",
      phrase_0a1604e803de: "← Homepage",
      phrase_b2ff6775089b: "♡ My Wishlist",
      phrase_c481dbfd4e64: "💬 Customer Support",
      phrase_1d5fbdb3d68c: "💬 Support",
      phrase_03cf154b18e2: "Password (at least 8 characters)",
      phrase_e12e84f0f492:
        "Continue with customer Sign In or account recovery.",
      phrase_ac5bf3a1f654:
        "Continue with Seller Sign In or account recovery. Eligible applications require marketplace approval.",
    },
  };
  if (
    window.BONGORA_SELECTED_LOCALE &&
    ["bn", "hi", "ar"].includes(window.BONGORA_SELECTED_LOCALE.lang)
  )
    dictionaries[window.BONGORA_SELECTED_LOCALE.lang] =
      window.BONGORA_SELECTED_LOCALE.dictionary;
  let lang = window.BONGORA_SELECTED_LOCALE?.lang || "en";
  try {
    const saved = localStorage.getItem("bongora_language");
    if (["en", "bn", "hi", "ar"].includes(saved)) lang = saved;
  } catch {}

  // Staff and identity-review labels share the existing lightweight translator.

  const legacyLocaleAliases = {
    হোম: "home",
    ক্যাটাগরি: "phrase_292c06f0045a",
    "সব ক্যাটাগরি": "allCategories",
    "সব পণ্য": "allProducts",
    খুঁজুন: "search",
    "আপনার পছন্দের পণ্য খুঁজুন…": "searchHint",
    কার্ট: "cart",
    অ্যাকাউন্ট: "accountMenu",
    "সাইন ইন": "signIn",
    "আমার অর্ডার": "orders",
    রিভিউ: "reviews",
    "লোড হচ্ছে…": "phrase_47d2a515ef2f",
    "নিশ্চিত করুন": "confirm",
    সংরক্ষণ: "save",
    ফোন: "phone",
    ইমেইল: "polish30",
    পাসওয়ার্ড: "password",
    ঠিকানা: "address",
    "নতুন এসেছে": "newArrivals",
    "ক্যাটাগরি এক্সপ্লোর করুন": "exploreCategories",
    "নতুন কিছু খুঁজুন, নিজের মানুষদের কাছ থেকে।": "discover",
    "দেশের সৃজনশীল উদ্যোক্তাদের পণ্য, গল্প আর স্বপ্ন—সব এক জায়গায়।": "heroDesc",
    "পণ্য দেখুন ↗": "heroButton",
    "বাংলাদেশের উদ্যোক্তাদের জন্য নতুন বাজার": "announcement",
    "আপনার পছন্দের ক্যাটাগরি": "categoryTitle",
    ডেলিভারি: "delivery",
    "ডেলিভারি এলাকা": "deliveryArea",
    থেকে: "from",
    গ্রাহক: "customer",
    "পছন্দের পণ্য খুঁজুন": "browseProducts",
    "পণ্য দেখুন": "viewProduct",
    মেনু: "polish0",
    সাজান: "phrase_bec69036aa27",
    "নতুন আগে": "phrase_d15efa178cf6",
    "দাম: কম থেকে বেশি": "polish9",
    "দাম: বেশি থেকে কম": "polish10",
    অর্ডার: "ordersColumn",
    "ক্যাটাগরি খুঁজুন": "local021_20",
    "পাসওয়ার্ড সঠিক নয়": "phrase_5b2d38b2fb1e",
    "অনুমোদিত পণ্য": "phrase_3305985eb1d2",
    নাম: "phrase_dcd1d5223f73",
    পণ্য: "phrase_fb9ef894175c",
    বিক্রেতা: "phrase_01498fa31d5a",
    দোকান: "phrase_d00aae6b7fbf",
    অনুমোদিত: "phrase_2687f86ed678",
    সম্পন্ন: "phrase_a4c3ed04a95a",
    সব: "facetAll",
    সময়: "phrase_33b93476cf59",
    দেখুন: "phrase_dcc839a4015c",
    "অর্ডার দেখা": "phrase_0345c9204d24",
    প্রোফাইল: "phrase_d696a35bdd18",
    "পণ্য খুঁজুন": "phrase_c65cb6b210b9",
    من: "from",
  };
  const reverse = new Map();
  for (const dict of Object.values(dictionaries))
    for (const [key, value] of Object.entries(dict)) reverse.set(value, key);
  const aliases = {
    "সব পণ্য →": "shopAll",
    "সব দেখুন →": "allCategories",
    "সব ক্যাটাগরি →": "allCategories",
    "সব ক্যাটাগরি": "allCategories",
    "সব পণ্য": "allProducts",
    খুঁজুন: "search",
    পণ্যসমূহ: "allProducts",
    হোম: "home",
    ক্যাটাগরি: "categories",
    কার্ট: "cart",
    "সেলার হোন": "becomeSeller",
    "Become a Seller ↗": "becomeSeller",
    Support: "support",
    Register: "register",
    Account: "accountMenu",
    "SHOP ALL PRODUCTS →": "shopAll",
    "আমার প্রোফাইল": "profile",
    "আমার অর্ডার": "orders",
    "আপনার পছন্দের ক্যাটাগরি": "categoryTitle",
    "আপনার পছন্দের পণ্য খুঁজুন…": "searchHint",
    "পণ্য খুঁজুন / Search products": "searchHint",
    "নতুন এসেছে": "newArrivals",
    "একটি Conversation নির্বাচন করুন": "chooseConversation",
    "আপনার শপিং ব্যাগ": "cart",
    "সাপোর্ট ও অভিযোগ": "support",
    "আপনার পাশে BongoraBD": "support",
    "সাইন ইন ↗": "signIn",
    "Help & Support": "helpSupport",
    "Sign In সফল হয়েছে।": "signedIn",
  };
  for (const [phrase, key] of Object.entries({
    ...legacyLocaleAliases,
    ...aliases,
  }))
    reverse.set(phrase, key);
  const folded = new Map();
  for (const [value, key] of reverse)
    folded.set(value.toLocaleLowerCase(), key);
  const lookup = (value) =>
    reverse.get(value) || folded.get(value.toLocaleLowerCase());
  const localeLoads = new Map();
  const languageCodes = ["en", "bn", "hi", "ar"];
  let languageRequest = 0;
  async function ensureLanguage(next) {
    if (dictionaries[next]) return;
    if (!localeLoads.has(next))
      localeLoads.set(
        next,
        fetch("/i18n-" + next + ".json?v=022", {
          cache: "force-cache",
          signal: AbortSignal.timeout(10000),
        })
          .then(async (r) => {
            if (!r.ok) throw Error("Language pack unavailable");
            const d = await r.json();
            if (
              !d ||
              typeof d !== "object" ||
              Object.values(d).some((v) => typeof v !== "string")
            )
              throw Error("Invalid language pack");
            dictionaries[next] = d;
            for (const [key, value] of Object.entries(d)) {
              reverse.set(value, key);
              folded.set(value.toLocaleLowerCase(), key);
            }
          })
          .catch((e) => {
            localeLoads.delete(next);
            throw e;
          }),
      );
    return localeLoads.get(next);
  }
  const originals = new WeakMap(),
    attrs = new WeakMap();
  let observer,
    pending = false;
  const translate = (k) => dictionaries[lang]?.[k] || dictionaries.en[k] || k;
  function skip(el) {
    return (
      !el ||
      el.closest(
        "script,style,code,pre,[data-no-translate],.language-menu,.mobile-languages,[data-current-language]",
      )
    );
  }
  function walk(root) {
    if (root.nodeType === 1 && root.matches?.("[data-i18n]")) {
      const value = translate(root.dataset.i18n);
      if (root.textContent !== value) root.textContent = value;
    }
    if (root.nodeType === 1) {
      for (const el of root.querySelectorAll("[data-i18n]")) {
        const value = translate(el.dataset.i18n);
        if (el.textContent !== value) el.textContent = value;
      }
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (skip(node.parentElement) || node.parentElement.closest("[data-i18n]"))
        continue;
      const value = node.nodeValue,
        key = lookup(value.trim()) || originals.get(node);
      if (!key || !dictionaries.en[key]) continue;
      originals.set(node, key);
      const next =
        value.slice(0, value.length - value.trimStart().length) +
        translate(key) +
        value.slice(value.trimEnd().length);
      if (value !== next) node.nodeValue = next;
    }
    const elements =
      root.nodeType === 1
        ? [
            root,
            ...root.querySelectorAll(
              "input,textarea,[placeholder],[title],[aria-label]",
            ),
          ]
        : [];
    for (const el of elements)
      for (const attr of ["placeholder", "title", "aria-label"]) {
        if (!el.hasAttribute(attr) || skip(el)) continue;
        let entry = attrs.get(el);
        if (!entry) {
          entry = {};
          attrs.set(el, entry);
        }
        const key = lookup(el.getAttribute(attr)) || entry[attr];
        if (key) {
          entry[attr] = key;
          el.setAttribute(attr, translate(key));
        }
      }
  }
  function apply() {
    pending = false;
    observer?.disconnect();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    walk(document.body);
    document
      .querySelectorAll("[data-current-language]")
      .forEach(
        (n) =>
          (n.textContent = {
            en: "English",
            bn: "বাংলা",
            hi: "हिन्दी",
            ar: "العربية",
          }[lang]),
      );
    document
      .querySelectorAll("[data-language]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.language === lang)),
      );
    observer?.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  }
  function schedule() {
    if (pending) return;
    pending = true;
    queueMicrotask(apply);
  }
  async function setLanguage(next) {
    if (!languageCodes.includes(next)) return false;
    const request = ++languageRequest;
    try {
      await ensureLanguage(next);
      if (request !== languageRequest) return false;
      lang = next;
      try {
        localStorage.setItem("bongora_language", next);
      } catch {}
      document.cookie = "bongora_lang=" + next + "; Path=/; SameSite=Lax";
      apply();
      document
        .querySelectorAll(".language-picker")
        .forEach((d) => (d.open = false));
      document.dispatchEvent(
        new CustomEvent("bongorabd:language", { detail: { lang: next } }),
      );
      return true;
    } catch {
      let n = document.getElementById("language-status");
      if (!n) {
        n = document.createElement("p");
        n.id = "language-status";
        n.setAttribute("role", "status");
        document.body.append(n);
      }
      n.textContent = "Could not load the selected language. Please retry.";
      return false;
    }
  }
  window.BongoraI18n = {
    t: translate,
    get language() {
      return lang;
    },
    setLanguage,
  };
  if (!document.querySelector(".language-picker")) {
    const parent =
      document.querySelector(".workspace-tools,.topbar,.work-sidebar") ||
      document.body;
    const d = document.createElement("details");
    d.className = "language-picker";
    d.innerHTML =
      '<summary aria-label="Change language"><span aria-hidden="true">◎</span><span data-current-language>English</span><span aria-hidden="true">⌄</span></summary><div class="language-menu">' +
      [
        ["en", "English"],
        ["bn", "বাংলা"],
        ["hi", "हिन्दी"],
        ["ar", "العربية"],
      ]
        .map(
          ([code, name]) =>
            '<button type="button" data-language="' +
            code +
            '">' +
            name +
            "</button>",
        )
        .join("") +
      "</div>";
    parent.append(d);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-language]");
    if (b) setLanguage(b.dataset.language);
    document.querySelectorAll(".language-picker[open]").forEach((d) => {
      if (!d.contains(e.target)) d.open = false;
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape")
      document.querySelectorAll(".language-picker[open]").forEach((d) => {
        d.open = false;
        d.querySelector("summary").focus();
      });
  });
  observer = new MutationObserver(schedule);
  apply();
  if (lang !== "en") setLanguage(lang);
})();
