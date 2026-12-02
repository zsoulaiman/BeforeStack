import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';

interface ServiceExport {
  serviceName: string;
  serviceKey: string;
  provider: string;
  category: string;
  cost: number | null;
  status: string;
  configuration: Record<string, unknown>;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const services: ServiceExport[] = body.services || [];
    const region = body.region || 'Region';
    
    // Create workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Cost Summary');
    
    // Set column widths
    worksheet.columns = [
      { width: 25 },  // Service Name
      { width: 8 },   // Qty
      { width: 55 },  // Specifications
      { width: 18 },  // PAYG
      { width: 20 },  // 1 Year CUD
      { width: 20 },  // 3 Year CUD
    ];
    
    // Title row
    worksheet.mergeCells('A1:F1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `GCP Resources Cost Summary | ${region}`;
    titleCell.font = { bold: true, size: 14 };
    titleCell.alignment = { horizontal: 'center' };
    
    // Subtitle row
    worksheet.mergeCells('A2:F2');
    const subtitleCell = worksheet.getCell('A2');
    subtitleCell.value = 'Compute Resources on GCP, Storage, Logging and Networking';
    subtitleCell.font = { bold: true, size: 12 };
    subtitleCell.alignment = { horizontal: 'center' };
    
    // Header row
    const headerRow = worksheet.getRow(3);
    const headers = ['Service Name', 'Qty', 'Specifications', 'PAYG', '1 Year Resource CUD\nCost/month', '3 Year Resource CUD\nCost/month'];
    headers.forEach((header, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = header;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4285F4' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCCCCCC' } },
        left: { style: 'thin', color: { argb: 'FFCCCCCC' } },
        bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } },
        right: { style: 'thin', color: { argb: 'FFCCCCCC' } },
      };
    });
    headerRow.height = 30;
    
    // Group services by category
    const categories: Record<string, ServiceExport[]> = {};
    services.forEach(service => {
      const cat = service.category || 'Other Resources';
      (categories[cat] ??= []).push(service);
    });
    
    const categoryOrder = [
      'Compute Resources',
      'Storage Resources',
      'Network & Security Resources',
      'Data & Analytics Resources',
      'Operations Resources',
      'Other Resources',
    ];
    
    let row = 4;
    let totalPayg = 0;
    let total1yr = 0;
    let total3yr = 0;
    
    for (const category of categoryOrder) {
      const categoryServices = categories[category];
      if (!categoryServices || categoryServices.length === 0) continue;
      
      // Category header
      worksheet.mergeCells(`A${row}:F${row}`);
      const catCell = worksheet.getCell(`A${row}`);
      catCell.value = category;
      catCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      catCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E88E5' } };
      catCell.alignment = { horizontal: 'center' };
      row++;
      
      // Services
      for (const service of categoryServices) {
        const config = service.configuration || {};
        const cost = service.cost || 0;
        
        // Build specifications
        const specs: string[] = [];
        for (const [key, value] of Object.entries(config)) {
          if (!['name', 'totalCost', 'shareableLink', 'advancedSettings'].includes(key) && value) {
            const formattedKey = key.replace(/_/g, ' ').replace(/GiB/g, ' (GiB)').replace(/Gib/g, ' (GiB)');
            const capitalizedKey = formattedKey.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            specs.push(`${capitalizedKey}: ${value}`);
          }
        }
        const specsText = specs.length > 0 ? specs.join('\n') : 'Default configuration';
        
        // CUD calculations
        const paygCost = cost;
        const cud1yr = cost * 0.88;
        const cud3yr = cost * 0.78;
        
        totalPayg += paygCost;
        total1yr += cud1yr;
        total3yr += cud3yr;
        
        const serviceRow = worksheet.getRow(row);
        serviceRow.getCell(1).value = service.serviceName;
        serviceRow.getCell(2).value = 1;
        serviceRow.getCell(2).alignment = { horizontal: 'center' };
        serviceRow.getCell(3).value = specsText;
        serviceRow.getCell(3).alignment = { wrapText: true, vertical: 'top' };
        serviceRow.getCell(4).value = `$${paygCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        serviceRow.getCell(4).alignment = { horizontal: 'right' };
        serviceRow.getCell(5).value = `$${cud1yr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        serviceRow.getCell(5).alignment = { horizontal: 'right' };
        serviceRow.getCell(6).value = `$${cud3yr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        serviceRow.getCell(6).alignment = { horizontal: 'right' };
        
        // Add borders
        for (let c = 1; c <= 6; c++) {
          serviceRow.getCell(c).border = {
            top: { style: 'thin', color: { argb: 'FFCCCCCC' } },
            left: { style: 'thin', color: { argb: 'FFCCCCCC' } },
            bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } },
            right: { style: 'thin', color: { argb: 'FFCCCCCC' } },
          };
        }
        
        const lineCount = Math.max(1, specsText.split('\n').length);
        serviceRow.height = Math.max(15, Math.min(200, lineCount * 15));
        row++;
      }
    }
    
    // Empty row
    row++;
    
    // Total Monthly (USD)
    worksheet.mergeCells(`A${row}:C${row}`);
    worksheet.getCell(`A${row}`).value = 'Total Monthly (USD)';
    worksheet.getCell(`A${row}`).font = { bold: true };
    worksheet.getCell(`A${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FE' } };
    worksheet.getCell(`A${row}`).alignment = { horizontal: 'right' };
    worksheet.getCell(`D${row}`).value = `$${totalPayg.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`D${row}`).font = { bold: true };
    worksheet.getCell(`D${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FE' } };
    worksheet.getCell(`E${row}`).value = `$${total1yr.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`E${row}`).font = { bold: true };
    worksheet.getCell(`E${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FE' } };
    worksheet.getCell(`F${row}`).value = `$${total3yr.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`F${row}`).font = { bold: true };
    worksheet.getCell(`F${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FE' } };
    row++;
    
    // Total for 1 Year (USD)
    worksheet.mergeCells(`A${row}:C${row}`);
    worksheet.getCell(`A${row}`).value = 'Total for 1 Year (USD)';
    worksheet.getCell(`A${row}`).font = { bold: true };
    worksheet.getCell(`A${row}`).alignment = { horizontal: 'right' };
    worksheet.getCell(`D${row}`).value = `$${(totalPayg * 12).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`D${row}`).font = { bold: true };
    worksheet.getCell(`E${row}`).value = `$${(total1yr * 12).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`E${row}`).font = { bold: true };
    worksheet.getCell(`F${row}`).value = `$${(total3yr * 12).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`F${row}`).font = { bold: true };
    row++;
    
    // Total for 3 Year (USD)
    worksheet.mergeCells(`A${row}:C${row}`);
    worksheet.getCell(`A${row}`).value = 'Total for 3 Year (USD)';
    worksheet.getCell(`A${row}`).font = { bold: true };
    worksheet.getCell(`A${row}`).alignment = { horizontal: 'right' };
    worksheet.getCell(`D${row}`).value = `$${(totalPayg * 36).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`D${row}`).font = { bold: true };
    worksheet.getCell(`E${row}`).value = `$${(total1yr * 36).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`E${row}`).font = { bold: true };
    worksheet.getCell(`F${row}`).value = `$${(total3yr * 36).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`F${row}`).font = { bold: true };
    row++;
    
    // SAR totals (1 USD = 3.75 SAR)
    const sarRate = 3.75;
    
    // Total for 1 Year (SAR)
    worksheet.mergeCells(`A${row}:C${row}`);
    worksheet.getCell(`A${row}`).value = 'Total for 1 Year (SAR)';
    worksheet.getCell(`A${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`A${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    worksheet.getCell(`A${row}`).alignment = { horizontal: 'right' };
    worksheet.getCell(`D${row}`).value = `SAR ${(totalPayg * 12 * sarRate).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`D${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`D${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    worksheet.getCell(`E${row}`).value = `SAR ${(total1yr * 12 * sarRate).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`E${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`E${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    worksheet.getCell(`F${row}`).value = `SAR ${(total3yr * 12 * sarRate).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`F${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`F${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    row++;
    
    // Total for 3 Year (SAR)
    worksheet.mergeCells(`A${row}:C${row}`);
    worksheet.getCell(`A${row}`).value = 'Total for 3 Year (SAR)';
    worksheet.getCell(`A${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`A${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    worksheet.getCell(`A${row}`).alignment = { horizontal: 'right' };
    worksheet.getCell(`D${row}`).value = `SAR ${(totalPayg * 36 * sarRate).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`D${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`D${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    worksheet.getCell(`E${row}`).value = `SAR ${(total1yr * 36 * sarRate).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`E${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`E${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    worksheet.getCell(`F${row}`).value = `SAR ${(total3yr * 36 * sarRate).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    worksheet.getCell(`F${row}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getCell(`F${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34A853' } };
    
    // Generate buffer
    const buffer = await workbook.xlsx.writeBuffer();
    
    // Generate filename
    const timestamp = new Date().toISOString().slice(0, 10);
    const filename = `GCP_Cost_Summary_${timestamp}.xlsx`;
    
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json(
      { error: 'Failed to generate export: ' + (error instanceof Error ? error.message : 'Unknown error') },
      { status: 500 }
    );
  }
}
