import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs/promises';

export const runtime = 'nodejs';

type Provider = 'aws' | 'azure' | 'gcp';

type CloudIconItem = {
  name: string;
  displayName: string;
  iconPath: string;
};

const toDisplayName = (name: string) => name.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const providerParam = (searchParams.get('provider') || '').toLowerCase();
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const name = (searchParams.get('name') || '').trim();
  const nameCi = (searchParams.get('name_ci') || '').trim() === '1';
  const limitParam = searchParams.get('limit');
  const offsetParam = searchParams.get('offset');

  const limit = Math.max(1, Math.min(200, Number(limitParam || 80) || 80));
  const offset = Math.max(0, Number(offsetParam || 0) || 0);

  if (providerParam !== 'aws' && providerParam !== 'azure' && providerParam !== 'gcp') {
    return NextResponse.json(
      { error: 'Invalid provider. Use aws, azure, or gcp.' },
      { status: 400 }
    );
  }

  const provider = providerParam as Provider;
  const folderName = provider === 'gcp' ? 'gcp_svg' : provider;
  const dir = path.join(process.cwd(), 'public', 'logo-cloud', folderName);

  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return NextResponse.json(
      { provider, services: [] satisfies CloudIconItem[] },
      { status: 200 }
    );
  }

  const svgs = entries.filter((f) => f.toLowerCase().endsWith('.svg'));

  const services: CloudIconItem[] = [];
  for (const file of svgs) {
    const base = file.replace(/\.svg$/i, '');

    if (provider === 'azure') {
      const m = base.match(/-icon-service-(.+)$/i);
      if (!m?.[1]) continue;
      const name = m[1].trim();
      const displayName = toDisplayName(name);
      if (q && !name.toLowerCase().includes(q) && !displayName.toLowerCase().includes(q)) continue;
      services.push({
        name,
        displayName,
        iconPath: `/logo-cloud/azure/${file}`,
      });
    } else if (provider === 'aws') {
      const name = base.trim();
      const displayName = toDisplayName(name);
      if (q && !name.toLowerCase().includes(q) && !displayName.toLowerCase().includes(q)) continue;
      services.push({
        name,
        displayName,
        iconPath: `/logo-cloud/aws/${file}`,
      });
    } else {
      const name = base.trim();
      const displayName = toDisplayName(name);
      if (q && !name.toLowerCase().includes(q) && !displayName.toLowerCase().includes(q)) continue;
      services.push({
        name,
        displayName,
        iconPath: `/logo-cloud/gcp_svg/${file}`,
      });
    }
  }

  const exactName = name;
  const filtered = exactName
    ? services.filter((s) => (nameCi ? s.name.toLowerCase() === exactName.toLowerCase() : s.name === exactName))
    : services;

  filtered.sort((a, b) => a.displayName.localeCompare(b.displayName));

  const total = filtered.length;
  const sliced = filtered.slice(offset, offset + limit);

  return NextResponse.json({ provider, total, offset, limit, services: sliced });
}
