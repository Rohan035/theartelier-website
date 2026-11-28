
(() => {
  const cfg = window.ARTELIER_CONFIG || {};
  const $ = (id) => document.getElementById(id);

  const categoryMap = {
    Jewellery: ["Rings", "Pendants", "Earrings"],
    "Paper art": ["Bookmarks", "Postcards"]
  };

  let supabaseClient = null;
  let products = [];
  let activeFilter = "All";
  let currentUser = null;
  let toastTimer;

  const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  function notify(message, error = false) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    el.style.background = error ? "#8a3328" : "#302a25";

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3600);
  }

  function adminNotice(message, error = false) {
    const el = $("admin-notice");
    el.textContent = message;
    el.className = "notice show" + (error ? " error" : "");
  }

  function isConfigured() {
    return cfg.SUPABASE_URL &&
      cfg.SUPABASE_ANON_KEY &&
      !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
      !cfg.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
  }

  function initialise() {
    $("year").textContent = new Date().getFullYear();

    if (!isConfigured() || !window.supabase?.createClient) {
      $("store-status").textContent = "Store setup required";
      $("product-grid").innerHTML = `
        <div class="empty-state">
          <h3>Your collection is being prepared.</h3>
          <p>The store owner needs to connect the Supabase project before products can be displayed.</p>
        </div>`;
      return;
    }

    supabaseClient = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY
    );

    loadProducts();

    supabaseClient.auth.getSession().then(({ data }) => {
      updateAuthUI(data.session?.user || null);
    });

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      updateAuthUI(session?.user || null);

      if (session?.user) {
        loadAdminProducts();
      }
    });
  }

  async function loadProducts() {
    $("store-status").textContent = "Loading collection…";

    const { data, error } = await supabaseClient
      .from("products")
      .select("id,name,description,collection,material,category,price,image_url,created_at")
      .eq("is_published", true)
      .order("created_at", { ascending: false });

    if (error) {
      $("store-status").textContent = "Could not load products";
      $("product-grid").innerHTML = `
        <div class="empty-state">
          <h3>We couldn't load the collection.</h3>
          <p>Please try again later.</p>
        </div>`;

      console.error(error);
      return;
    }

    products = data || [];

    $("store-status").textContent =
      `${products.length} handmade ${products.length === 1 ? "piece" : "pieces"}`;

    renderProducts();
  }

  function matchesFilter(p, filter) {
    if (filter === "All") return true;

    if (filter === "Jewellery" || filter === "Paper art") {
      return p.collection === filter;
    }

    if (filter === "Resin" || filter === "Wire") {
      return p.material === filter;
    }

    return p.category === filter;
  }

  function renderProducts() {
    const host = $("product-grid");
    const shown = products.filter(p => matchesFilter(p, activeFilter));

    if (!shown.length) {
      host.innerHTML = `
        <div class="empty-state">
          <div class="eyebrow">A little space for something lovely</div>
          <h3>No products here just yet.</h3>
          <p>Check another collection soon. New handmade pieces will appear here.</p>
        </div>`;
      return;
    }

    host.innerHTML = shown.map(p => {
      const label = p.collection === "Jewellery"
        ? `${p.material} · ${p.category}`
        : p.category;

      const message =
        `Hello! I'm interested in "${p.name}"${p.price ? ` (${p.price})` : ""}. Could you please share more details?`;

      const wa = `https://wa.me/${encodeURIComponent(cfg.WHATSAPP_NUMBER || "")}?text=${encodeURIComponent(message)}`;

      const price = p.price
        ? `<div class="product-price">${escapeHtml(p.price)}</div>`
        : "";

      return `
        <article class="product-card">
          <div class="product-photo">
            <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" loading="lazy">
          </div>
          <div class="product-info">
            <div class="product-tag">${escapeHtml(label)}</div>
            <h3>${escapeHtml(p.name)}</h3>
            <p>${escapeHtml(p.description || "Thoughtfully handmade, one detail at a time.")}</p>
            ${price}
            <a class="whatsapp-button"
              href="${wa}"
              target="_blank"
              rel="noopener noreferrer"
              ${!cfg.WHATSAPP_NUMBER || cfg.WHATSAPP_NUMBER.includes("YOUR_")
                ? 'aria-disabled="true" onclick="return false" title="Store owner: configure WhatsApp number in config.js"'
                : ""}>
              Order on WhatsApp ↗
            </a>
          </div>
        </article>`;
    }).join("");
  }

  function setFilter(filter) {
    activeFilter = filter;

    document.querySelectorAll(".filter").forEach(b => {
      b.classList.toggle("active", b.dataset.filter === filter);
    });

    renderProducts();
  }

  document.querySelectorAll(".filter").forEach(b => {
    b.addEventListener("click", () => setFilter(b.dataset.filter));
  });

  document.querySelectorAll("[data-filter]").forEach(a => {
    if (a.tagName === "A") {
      a.addEventListener("click", () => setFilter(a.dataset.filter));
    }
  });

  function openAdmin() {
    $("admin-modal").classList.add("open");
    $("admin-modal").setAttribute("aria-hidden", "false");

    if (!supabaseClient) {
      adminNotice("Store connection is not configured yet. Follow the setup guide in README.", true);
    }
  }

  function closeAdmin() {
    $("admin-modal").classList.remove("open");
    $("admin-modal").setAttribute("aria-hidden", "true");
  }

  $("admin-open").addEventListener("click", openAdmin);
  $("admin-close").addEventListener("click", closeAdmin);

  $("admin-modal").addEventListener("click", e => {
    if (e.target === $("admin-modal")) closeAdmin();
  });

  $("mobile-menu").addEventListener("click", () => {
    $("nav-links")?.classList.toggle("mobile-open");
  });

  document.querySelector(".nav-links").id = "nav-links";

  function updateAuthUI(user) {
    currentUser = user;

    const loggedIn = Boolean(user);

    $("login-form").hidden = loggedIn;
    $("dashboard").hidden = !loggedIn;

    if (loggedIn) {
      $("admin-identity").textContent =
        `Signed in as ${user.email || "store administrator"}`;

      loadAdminProducts();
    }
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();

    if (!supabaseClient) {
      return adminNotice("Configure Supabase first. See README.", true);
    }

    const { error } = await supabaseClient.auth.signInWithPassword({
      email: $("login-email").value.trim(),
      password: $("login-password").value
    });

    if (error) {
      adminNotice(error.message, true);
    } else {
      adminNotice("Signed in successfully.");
      $("login-password").value = "";
    }
  });

  $("logout-button").addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      adminNotice(error.message, true);
    } else {
      resetProductForm();
      adminNotice("You have signed out.");
    }
  });

  // Update category options and material visibility.
  function updateCategoryOptions() {
    const collection = $("product-collection").value;

    $("product-category").innerHTML = categoryMap[collection]
      .map(c => `<option value="${c}">${c}</option>`)
      .join("");

    updateMaterialVisibility();
  }

  // Material is required only for Jewellery.
  function updateMaterialVisibility() {
    const collection = $("product-collection").value;
    const materialGroup = $("material-group");

    materialGroup.style.display =
      collection === "Jewellery" ? "" : "none";

    $("product-material").disabled =
      collection !== "Jewellery";
  }

  $("product-collection").addEventListener("change", updateCategoryOptions);

  updateCategoryOptions();

  function resetProductForm() {
    $("product-form").reset();

    $("product-id").value = "";

    $("product-form-title").textContent = "Add a product";
    $("save-product").textContent = "Publish product";
    $("cancel-edit").hidden = true;

    updateCategoryOptions();

    $("product-material").value = "Resin";
  }

  $("cancel-edit").addEventListener("click", resetProductForm);

  async function loadAdminProducts() {
    if (!supabaseClient || !currentUser) return;

    const { data, error } = await supabaseClient
      .from("products")
      .select("id,name,collection,material,category,image_url,price")
      .order("created_at", { ascending: false });

    const host = $("admin-product-list");

    if (error) {
      host.innerHTML = `
        <p class="help-text">
          Could not load products. Check that this account has the admin role.
        </p>`;
      return;
    }

    if (!data?.length) {
      host.innerHTML = `
        <p class="help-text">
          No products published yet. Add your first product above.
        </p>`;
      return;
    }

    host.innerHTML = data.map(p => `
      <div class="admin-product-row">
        <img src="${escapeHtml(p.image_url)}" alt="">
        <div class="admin-product-meta">
          <strong>${escapeHtml(p.name)}</strong>
          <span>
            ${escapeHtml(p.collection)} ·
            ${escapeHtml(p.material || p.category)} ·
            ${escapeHtml(p.category)}
          </span>
        </div>
        <div class="admin-row-actions">
          <button type="button" data-edit="${p.id}">EDIT</button>
          <button type="button" data-delete="${p.id}">DELETE</button>
        </div>
      </div>
    `).join("");

    host.querySelectorAll("[data-edit]").forEach(b => {
      b.addEventListener("click", () => editProduct(b.dataset.edit));
    });

    host.querySelectorAll("[data-delete]").forEach(b => {
      b.addEventListener("click", () => deleteProduct(b.dataset.delete));
    });
  }

  async function editProduct(id) {
    const { data, error } = await supabaseClient
      .from("products")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      return adminNotice(error?.message || "Product not found.", true);
    }

    $("product-id").value = data.id;
    $("product-name").value = data.name;
    $("product-description").value = data.description || "";

    $("product-collection").value = data.collection;

    updateCategoryOptions();

    $("product-category").value = data.category;

    // Restore the saved material for Jewellery.
    $("product-material").value = data.material || "Resin";

    updateMaterialVisibility();

    $("product-price").value = data.price || "";
    $("product-image").value = "";

    $("product-form-title").textContent = "Edit product";
    $("save-product").textContent = "Save changes";
    $("cancel-edit").hidden = false;

    $("product-form-title").scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }

  async function deleteProduct(id) {
    if (!confirm("Delete this product from the store?")) return;

    const { error } = await supabaseClient
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      return adminNotice(error.message, true);
    }

    notify("Product deleted.");

    await loadProducts();
    await loadAdminProducts();
  }

  $("product-form").addEventListener("submit", async e => {
    e.preventDefault();

    if (!currentUser) {
      return adminNotice("Please sign in first.", true);
    }

    const name = $("product-name").value.trim();
    const collection = $("product-collection").value;
    const category = $("product-category").value;

    // Jewellery requires Resin or Wire.
    // Paper art must have NULL material.
    const material = collection === "Jewellery"
      ? $("product-material").value
      : null;

    // Keep the category exactly as selected.
    const simpleCategory = category;

    const file = $("product-image").files[0];
    const existingId = $("product-id").value;

    if (!categoryMap[collection]?.includes(category)) {
      return adminNotice("Please select a valid category.", true);
    }

    if (
      collection === "Jewellery" &&
      !["Resin", "Wire"].includes(material)
    ) {
      return adminNotice("Please select Resin or Wire as the material.", true);
    }

    if (
      file &&
      (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 5 * 1024 * 1024)
    ) {
      return adminNotice("Choose a JPG, PNG or WebP image smaller than 5 MB.", true);
    }

    if (!existingId && !file) {
      return adminNotice("Please choose a product image.", true);
    }

    $("save-product").disabled = true;
    $("save-product").textContent = "Saving…";

    try {
      let imagePath = null;
      let imageUrl = null;

      if (file) {
        const ext = file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : "jpg";

        imagePath = `${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await supabaseClient
          .storage
          .from("product-images")
          .upload(imagePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
          });

        if (uploadError) throw uploadError;

        imageUrl = supabaseClient
          .storage
          .from("product-images")
          .getPublicUrl(imagePath).data.publicUrl;
      }

      const payload = {
        name,
        description: $("product-description").value.trim(),
        collection,
        material,
        category: simpleCategory,
        price: $("product-price").value.trim(),
        updated_at: new Date().toISOString()
      };

      if (imagePath) {
        payload.image_path = imagePath;
        payload.image_url = imageUrl;
      }

      let result;

      if (existingId) {
        result = await supabaseClient
          .from("products")
          .update(payload)
          .eq("id", existingId);
      } else {
        result = await supabaseClient
          .from("products")
          .insert({
            ...payload,
            image_path: imagePath,
            image_url: imageUrl,
            is_published: true
          });
      }

      if (result.error) {
        if (imagePath) {
          await supabaseClient
            .storage
            .from("product-images")
            .remove([imagePath]);
        }

        throw result.error;
      }

      adminNotice(existingId ? "Product updated." : "Product published.");

      notify(
        existingId
          ? "Product updated successfully."
          : "Your product is now online."
      );

      resetProductForm();

      await loadProducts();
      await loadAdminProducts();

    } catch (err) {
      console.error("Product save error:", err);
      adminNotice(
        err.message || "Something went wrong while saving the product.",
        true
      );

    } finally {
      $("save-product").disabled = false;

      $("save-product").textContent =
        $("product-id").value ? "Save changes" : "Publish product";
    }
  });

  initialise();
})();
