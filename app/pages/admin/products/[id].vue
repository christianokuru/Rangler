<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Edit product', robots: 'noindex' })
const route = useRoute()
const id = computed(() => String(route.params.id))
const isNew = computed(() => id.value === 'new')
const { call } = useAdminApi()

interface Variant { id: string, sku: string, metal: string, caratLabel: string | null, size: string, priceKobo: number, compareAtKobo: number | null, stockAvailable: number, stockReserved: number, isActive: boolean, version: number }
interface Image { id: string, src: string, alt: string, position: number }
const meta = ref<{ categories: { id: string, name: string }[], products: { id: string, name: string }[] }>({ categories: [], products: [] })
const form = reactive({ name: '', slug: '', subtitle: '', description: '', categoryId: '', status: 'draft' as 'draft' | 'active' | 'archived', shape: null as Shape | null, featured: false, pairProductId: null as string | null, details: [] as { label: string, value: string }[], version: 1 })
const variants = ref<(Variant & { priceNaira: number })[]>([])
const images = ref<Image[]>([])
const saving = ref(false)
// Until the product has loaded the form is empty: saving then would wipe it.
const loaded = ref(false)

async function load() {
  loaded.value = false
  const [m, p] = await Promise.all([call(api('/api/admin/meta')), isNew.value ? null : call(api(`/api/admin/products/${id.value}`))])
  meta.value = m ?? meta.value
  if (isNew.value) return (loaded.value = true)
  if (!p) return
  Object.assign(form, { name: p.name, slug: p.slug, subtitle: p.subtitle ?? '', description: p.description, categoryId: p.categoryId, status: p.status, shape: p.shape, featured: p.featured, pairProductId: p.pairProductId, details: p.details, version: p.version })
  variants.value = p.variants.map(v => ({ ...v, priceNaira: v.priceKobo / 100 }))
  images.value = p.images
  loaded.value = true
}
onMounted(load)
watch(() => form.name, (name) => {
  if (isNew.value) form.slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
})

async function save() {
  if (!loaded.value) return
  saving.value = true
  const body = { name: form.name, slug: form.slug, subtitle: form.subtitle || undefined, description: form.description, categoryId: form.categoryId, status: form.status, shape: form.shape as Shape | null, details: form.details.filter(d => d.label && d.value), pairProductId: form.pairProductId, featured: form.featured }
  const result = isNew.value
    ? await call(api('/api/admin/products', { method: 'POST', body }), 'Product created')
    : await call(api(`/api/admin/products/${id.value}`, { method: 'PUT', body: { ...body, version: form.version } }), 'Saved')
  saving.value = false
  if (result && isNew.value) await navigateTo(`/admin/products/${result.id}`, { replace: true })
  else if (result) form.version = result.version
}

async function saveVariant(v: Variant & { priceNaira: number }) {
  const updated = await call(api(`/api/admin/products/${id.value}/variants/${v.id}`, { method: 'PUT', body: { priceKobo: Math.round(v.priceNaira * 100), stockAvailable: v.stockAvailable, isActive: v.isActive, version: v.version } }), `${v.sku} saved`)
  if (updated) Object.assign(v, updated, { priceNaira: updated.priceKobo / 100 })
}

const newVariant = reactive({ sku: '', metal: 'yellow-gold' as MetalCode, caratLabel: '', size: '6' as (typeof RING_SIZES)[number], priceNaira: 0, stockAvailable: 0 })
async function addVariant() {
  const created = await call(api(`/api/admin/products/${id.value}/variants`, { method: 'POST', body: { sku: newVariant.sku, metal: newVariant.metal as MetalCode, caratLabel: newVariant.caratLabel || null, size: newVariant.size as (typeof RING_SIZES)[number], priceKobo: Math.round(newVariant.priceNaira * 100), stockAvailable: newVariant.stockAvailable, isActive: true } }), 'Variant added')
  if (created) {
    variants.value.push({ ...created, priceNaira: created.priceKobo / 100 })
    newVariant.sku = ''
  }
}

const upload = reactive({ file: null as File | null, alt: '', busy: false, error: '' })
async function uploadImage() {
  if (!upload.file) return
  upload.busy = true
  upload.error = ''
  try {
    const { blobs, width, height } = await toWebpSizes(upload.file)
    const fd = new FormData()
    for (const [w, blob] of Object.entries(blobs)) fd.append(`w${w}`, blob, `w${w}.webp`)
    fd.append('alt', upload.alt)
    fd.append('width', String(width))
    fd.append('height', String(height))
    const image = await call(api(`/api/admin/products/${id.value}/images`, { method: 'POST', body: fd }), 'Image uploaded')
    if (image) {
      images.value.push(image)
      upload.file = null
      upload.alt = ''
    }
  }
  catch (e) {
    upload.error = errorMessage(e)
  }
  finally {
    upload.busy = false
  }
}
async function removeImage(imageId: string) {
  if (await call(api(`/api/admin/products/${id.value}/images/${imageId}`, { method: 'DELETE' }), 'Image removed')) images.value = images.value.filter(i => i.id !== imageId)
}
const deleteOpen = ref(false)
async function remove() {
  if (await call(api(`/api/admin/products/${id.value}`, { method: 'DELETE' }), 'Product deleted')) await navigateTo('/admin/products')
}
const metalItems = METALS.map(m => ({ label: m.label, value: m.code }))
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar :title="isNew ? 'New product' : form.name">
        <template #leading>
          <UButton
            to="/admin/products"
            icon="i-lucide-arrow-left"
            variant="ghost"
            color="neutral"
            aria-label="Back to products"
          />
        </template>
        <template #right>
          <UButton
            v-if="!isNew && form.status === 'active'"
            :to="`/ring/${form.slug}`"
            target="_blank"
            variant="ghost"
            color="neutral"
            icon="i-lucide-external-link"
            label="View"
          />
          <UButton
            :loading="saving || !loaded"
            :disabled="!loaded"
            label="Save"
            @click="save"
          />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <div class="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <UCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Name"
              required
            >
              <UInput
                v-model="form.name"
                class="w-full"
                maxlength="80"
              />
            </UFormField>
            <UFormField
              label="URL slug"
              required
            >
              <UInput
                v-model="form.slug"
                class="w-full"
                maxlength="80"
              />
            </UFormField>
            <UFormField
              label="Subtitle"
              class="sm:col-span-2"
            >
              <UInput
                v-model="form.subtitle"
                class="w-full"
                maxlength="120"
              />
            </UFormField>
            <UFormField
              label="Description"
              class="sm:col-span-2"
              required
            >
              <UTextarea
                v-model="form.description"
                :rows="5"
                class="w-full"
                maxlength="4000"
              />
            </UFormField>
            <UFormField
              label="Category"
              required
            >
              <USelect
                v-model="form.categoryId"
                :items="meta.categories.map(c => ({ label: c.name, value: c.id }))"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Status">
              <USelect
                v-model="form.status"
                :items="['draft', 'active', 'archived']"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Shape">
              <USelect
                v-model="form.shape"
                :items="[{ label: 'None', value: null }, ...SHAPES.map(s => ({ label: s, value: s }))]"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Complete the pair with">
              <USelect
                v-model="form.pairProductId"
                :items="[{ label: 'None', value: null }, ...meta.products.filter(p => p.id !== id).map(p => ({ label: p.name, value: p.id }))]"
                class="w-full"
              />
            </UFormField>
            <USwitch
              v-model="form.featured"
              label="Featured on the home page"
            />
          </div>
          <div class="mt-6">
            <p class="font-medium text-sm mb-2">
              Details (shown as a table on the product page)
            </p>
            <div
              v-for="(d, i) in form.details"
              :key="i"
              class="flex gap-2 mb-2"
            >
              <UInput
                v-model="d.label"
                placeholder="Label"
                maxlength="40"
              />
              <UInput
                v-model="d.value"
                placeholder="Value"
                maxlength="80"
                class="flex-1"
              />
              <UButton
                icon="i-lucide-x"
                variant="ghost"
                color="neutral"
                aria-label="Remove row"
                @click="form.details.splice(i, 1)"
              />
            </div>
            <UButton
              v-if="form.details.length < 12"
              size="sm"
              variant="outline"
              color="neutral"
              icon="i-lucide-plus"
              label="Add row"
              @click="form.details.push({ label: '', value: '' })"
            />
          </div>
        </UCard>

        <UCard v-if="!isNew">
          <template #header>
            <p class="font-medium">
              Images
            </p>
          </template>
          <div class="grid grid-cols-3 gap-2">
            <div
              v-for="img in images"
              :key="img.id"
              class="relative"
            >
              <img
                :src="imageUrl(img.src, 200)"
                :alt="img.alt"
                class="w-full aspect-[4/5] object-cover"
              >
              <UButton
                icon="i-lucide-trash-2"
                size="xs"
                color="error"
                class="absolute top-1 right-1"
                :aria-label="`Remove ${img.alt}`"
                @click="removeImage(img.id)"
              />
            </div>
          </div>
          <div class="flex flex-col gap-2 mt-4">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="text-sm"
              @change="upload.file = ($event.target as HTMLInputElement).files?.[0] ?? null"
            >
            <UInput
              v-model="upload.alt"
              placeholder="Describe the photo (alt text)"
              maxlength="160"
            />
            <UAlert
              v-if="upload.error"
              color="error"
              variant="subtle"
              :title="upload.error"
            />
            <UButton
              :disabled="!upload.file || !upload.alt"
              :loading="upload.busy"
              label="Upload"
              icon="i-lucide-upload"
              @click="uploadImage"
            />
          </div>
        </UCard>
      </div>

      <UCard v-if="!isNew">
        <template #header>
          <p class="font-medium">
            Variants and stock <span class="text-muted text-sm">({{ variants.length }})</span>
          </p>
        </template>
        <div class="overflow-x-auto max-h-[480px]">
          <table class="w-full text-sm">
            <thead class="text-left text-muted sticky top-0 bg-default">
              <tr>
                <th class="py-2 pr-2">
                  SKU
                </th><th class="pr-2">
                  Metal
                </th><th class="pr-2">
                  Carat
                </th><th class="pr-2">
                  Size
                </th><th class="pr-2">
                  Price (₦)
                </th><th class="pr-2">
                  Stock
                </th><th class="pr-2">
                  Reserved
                </th><th class="pr-2">
                  Active
                </th><th />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="v in variants"
                :key="v.id"
                class="border-t border-default"
              >
                <td class="py-1 pr-2 font-mono text-xs">
                  {{ v.sku }}
                </td>
                <td class="pr-2">
                  {{ METALS.find(m => m.code === v.metal)?.label }}
                </td>
                <td class="pr-2">
                  {{ v.caratLabel ?? '–' }}
                </td>
                <td class="pr-2">
                  {{ v.size }}
                </td>
                <td class="pr-2">
                  <UInput
                    v-model.number="v.priceNaira"
                    :aria-label="`Price for ${v.sku} (₦)`"
                    type="number"
                    min="1"
                    size="sm"
                    class="w-32"
                  />
                </td>
                <td class="pr-2">
                  <UInput
                    v-model.number="v.stockAvailable"
                    :aria-label="`Stock for ${v.sku}`"
                    type="number"
                    min="0"
                    size="sm"
                    class="w-20"
                  />
                </td>
                <td class="pr-2 tabular-nums">
                  {{ v.stockReserved }}
                </td>
                <td class="pr-2">
                  <USwitch
                    v-model="v.isActive"
                    size="sm"
                    :aria-label="`${v.sku} active`"
                  />
                </td>
                <td>
                  <UButton
                    size="xs"
                    variant="outline"
                    color="neutral"
                    label="Save"
                    :aria-label="`Save ${v.sku}`"
                    @click="saveVariant(v)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <form
          class="flex flex-wrap gap-2 items-end mt-4"
          @submit.prevent="addVariant"
        >
          <UFormField label="SKU">
            <UInput
              v-model="newVariant.sku"
              size="sm"
              placeholder="ADAEZE-YG-15-6"
            />
          </UFormField>
          <UFormField label="Metal">
            <USelect
              v-model="newVariant.metal"
              :items="metalItems"
              size="sm"
              class="w-36"
            />
          </UFormField>
          <UFormField label="Carat">
            <UInput
              v-model="newVariant.caratLabel"
              size="sm"
              placeholder="1.5"
              class="w-20"
            />
          </UFormField>
          <UFormField label="Size">
            <USelect
              v-model="newVariant.size"
              :items="[...RING_SIZES]"
              size="sm"
              class="w-24"
            />
          </UFormField>
          <UFormField label="Price (₦)">
            <UInput
              v-model.number="newVariant.priceNaira"
              type="number"
              size="sm"
              class="w-32"
            />
          </UFormField>
          <UFormField label="Stock">
            <UInput
              v-model.number="newVariant.stockAvailable"
              type="number"
              size="sm"
              class="w-20"
            />
          </UFormField>
          <UButton
            type="submit"
            size="sm"
            icon="i-lucide-plus"
            label="Add variant"
          />
        </form>
      </UCard>

      <div v-if="!isNew">
        <UButton
          color="error"
          variant="outline"
          icon="i-lucide-trash-2"
          label="Delete product"
          @click="deleteOpen = true"
        />
      </div>
      <UModal
        v-model:open="deleteOpen"
        title="Delete this product?"
        description="It disappears from the store. Past orders keep their details."
      >
        <template #footer>
          <UButton
            variant="outline"
            color="neutral"
            label="Cancel"
            @click="deleteOpen = false"
          />
          <UButton
            color="error"
            label="Delete"
            @click="remove"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
