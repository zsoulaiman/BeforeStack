
import React from 'react';

export interface ShapeDefinition {
    id: string;
    name: string;
    category: string;
    defaultWidth: number;
    defaultHeight: number;
    type: string;
    render: (props: { width: number; height: number; strokeWidth: number; fill: string; stroke: string }) => React.ReactNode;
}

export const SHAPE_CATEGORIES = {
    basic: { name: 'Basic Shapes', icon: 'Shapes' },
    flowchart: { name: 'Flowchart', icon: 'GitMerge' },
    network: { name: 'Network', icon: 'Server' },
    arrows: { name: 'Arrows', icon: 'ArrowRight' },
    ui: { name: 'UI Elements', icon: 'Layout' },
};

export const SHAPE_LIBRARY: ShapeDefinition[] = [
    // === BASIC SHAPES ===
    {
        id: 'rectangle',
        name: 'Rectangle',
        category: 'basic',
        type: 'rectangle',
        defaultWidth: 100,
        defaultHeight: 80,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2
            } height={height - strokeWidth * 2} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'rounded_rectangle',
        name: 'Rounded Rectangle',
        category: 'basic',
        type: 'rectangle',
        defaultWidth: 100,
        defaultHeight: 80,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2
            } height={height - strokeWidth * 2} rx={10} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'circle',
        name: 'Circle',
        category: 'basic',
        type: 'circle',
        defaultWidth: 100,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <circle cx={width / 2
            } cy={height / 2} r={(Math.min(width, height) - strokeWidth * 2) / 2} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'triangle',
        name: 'Triangle',
        category: 'basic',
        type: 'triangle',
        defaultWidth: 100,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <path d={`M${width / 2} ${strokeWidth} L${width - strokeWidth} ${height - strokeWidth} L${strokeWidth} ${height - strokeWidth} Z`
            } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'diamond',
        name: 'Diamond',
        category: 'basic',
        type: 'diamond',
        defaultWidth: 100,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <path d={`M${width / 2} ${strokeWidth} L${width - strokeWidth} ${height / 2} L${width / 2} ${height - strokeWidth} L${strokeWidth} ${height / 2} Z`
            } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'hexagon',
        name: 'Hexagon',
        category: 'basic',
        type: 'hexagon',
        defaultWidth: 100,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => {
            const w = width - strokeWidth * 2;
            const h = height - strokeWidth * 2;
            const x = strokeWidth;
            const y = strokeWidth;
            return (
                <path d={`M${x + w * 0.25} ${y} L${x + w * 0.75} ${y} L${x + w} ${y + h * 0.5} L${x + w * 0.75} ${y + h} L${x + w * 0.25} ${y + h} L${x} ${y + h * 0.5} Z`
                } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            );
        },
    },
    {
        id: 'cylinder',
        name: 'Cylinder',
        category: 'basic',
        type: 'cylinder',
        defaultWidth: 80,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => {
            const rx = width / 2 - strokeWidth;
            const ry = height * 0.15;
            return (
                <g>
                    <path d={`M${strokeWidth} ${ry + strokeWidth} L${strokeWidth} ${height - ry - strokeWidth} A${rx} ${ry} 0 0 0 ${width - strokeWidth} ${height - ry - strokeWidth} L${width - strokeWidth} ${ry + strokeWidth}`
                    } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                    <ellipse cx={width / 2} cy={ry + strokeWidth
                    } rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                    <ellipse cx={width / 2} cy={height - ry - strokeWidth} rx={rx} ry={ry} fill="none" stroke={stroke} strokeWidth={strokeWidth} />
                </g>
            )
        }
    },
    {
        id: 'cloud',
        name: 'Cloud',
        category: 'basic',
        type: 'cloud',
        defaultWidth: 120,
        defaultHeight: 80,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <path d="M25,48 C25,61.8071187 36.1928813,73 50,73 L110,73 C123.807119,73 135,61.8071187 135,48 C135,34.1928813 123.807119,23 110,23 C110,23 110,23 110,23 C110,10.2974575 99.7025425,0 87,0 C75.5683281,0 66.1171784,8.34276535 64.3150531,19.2778631 C61.7617694,17.1553655 58.5222288,16 55,16 C43.954305,16 35,24.954305 35,36 C35,37.3807119 35.1398706,38.7292951 35.4059738,40.0334816 C29.3973956,41.2464016 25,44.3338385 25,48 Z" transform={`scale(${width / 160}, ${height / 100})`
            } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },

    // === FLOWCHART ===
    {
        id: 'process',
        name: 'Process',
        category: 'flowchart',
        type: 'rectangle',
        defaultWidth: 120,
        defaultHeight: 60,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2
            } height={height - strokeWidth * 2} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'decision',
        name: 'Decision',
        category: 'flowchart',
        type: 'diamond',
        defaultWidth: 100,
        defaultHeight: 80,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <path d={`M${width / 2} ${strokeWidth} L${width - strokeWidth} ${height / 2} L${width / 2} ${height - strokeWidth} L${strokeWidth} ${height / 2} Z`
            } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'terminator',
        name: 'Terminator',
        category: 'flowchart',
        type: 'capsule',
        defaultWidth: 120,
        defaultHeight: 60,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2
            } height={height - strokeWidth * 2} rx={height / 2} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },
    {
        id: 'data',
        name: 'Data (I/O)',
        category: 'flowchart',
        type: 'parallelogram',
        defaultWidth: 120,
        defaultHeight: 60,
        render: ({ width, height, strokeWidth, fill, stroke }) => {
            const skew = 20;
            return (
                <path d={`M${skew + strokeWidth} ${strokeWidth} L${width - strokeWidth} ${strokeWidth} L${width - skew - strokeWidth} ${height - strokeWidth} L${strokeWidth} ${height - strokeWidth} Z`
                } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            );
        },
    },
    {
        id: 'document',
        name: 'Document',
        category: 'flowchart',
        type: 'document',
        defaultWidth: 100,
        defaultHeight: 80,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <path d={`M${strokeWidth} ${strokeWidth} L${width - strokeWidth} ${strokeWidth} L${width - strokeWidth} ${height - 20} Q${width / 2} ${height + 10} ${strokeWidth} ${height - 20} Z`
            } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        ),
    },

    // === ARROWS ===
    {
        id: 'arrow_right',
        name: 'Arrow Right',
        category: 'arrows',
        type: 'arrow',
        defaultWidth: 100,
        defaultHeight: 40,
        render: ({ width, height, strokeWidth, fill, stroke }) => {
            const h = height - strokeWidth * 2;
            const w = width - strokeWidth * 2;
            const x = strokeWidth;
            const y = strokeWidth;
            return (
                <path d={`M${x} ${y + h * 0.35} L${x + w * 0.7} ${y + h * 0.35} L${x + w * 0.7} ${y} L${x + w} ${y + h * 0.5} L${x + w * 0.7} ${y + h} L${x + w * 0.7} ${y + h * 0.65} L${x} ${y + h * 0.65} Z`
                } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            );
        },
    },
    {
        id: 'arrow_left',
        name: 'Arrow Left',
        category: 'arrows',
        type: 'arrow',
        defaultWidth: 100,
        defaultHeight: 40,
        render: ({ width, height, strokeWidth, fill, stroke }) => {
            const h = height - strokeWidth * 2;
            const w = width - strokeWidth * 2;
            const x = strokeWidth;
            const y = strokeWidth;
            return (
                <path d={`M${x + w} ${y + h * 0.35} L${x + w * 0.3} ${y + h * 0.35} L${x + w * 0.3} ${y} L${x} ${y + h * 0.5} L${x + w * 0.3} ${y + h} L${x + w * 0.3} ${y + h * 0.65} L${x + w} ${y + h * 0.65} Z`
                } fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            );
        },
    },
    // === NETWORK ===
    {
        id: 'server',
        name: 'Server',
        category: 'network',
        type: 'rectangle',
        defaultWidth: 60,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <g>
                <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2} height={height - strokeWidth * 2} rx={4} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                <line x1={strokeWidth + 10} y1={20} x2={width - strokeWidth - 10} y2={20} stroke={stroke} strokeWidth={strokeWidth} />
                <line x1={strokeWidth + 10} y1={height - 20} x2={width - strokeWidth - 10} y2={height - 20} stroke={stroke} strokeWidth={strokeWidth} />
                <circle cx={width / 2} cy={height / 2} r={5} fill={stroke} />
            </g>
        ),
    },
    {
        id: 'database',
        name: 'Database',
        category: 'network',
        type: 'cylinder',
        defaultWidth: 80,
        defaultHeight: 100,
        render: ({ width, height, strokeWidth, fill, stroke }) => {
            const rx = width / 2 - strokeWidth;
            const ry = height * 0.15;
            return (
                <g>
                    <path d={`M${strokeWidth} ${ry + strokeWidth} L${strokeWidth} ${height - ry - strokeWidth} A${rx} ${ry} 0 0 0 ${width - strokeWidth} ${height - ry - strokeWidth} L${width - strokeWidth} ${ry + strokeWidth}`} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                    <ellipse cx={width / 2} cy={ry + strokeWidth} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                    <path d={`M${strokeWidth} ${ry + strokeWidth} A${rx} ${ry} 0 0 0 ${width - strokeWidth} ${ry + strokeWidth}`} fill="none" stroke={stroke} strokeWidth={strokeWidth} />
                    <path d={`M${strokeWidth} ${height * 0.5} A${rx} ${ry} 0 0 0 ${width - strokeWidth} ${height * 0.5}`} fill="none" stroke={stroke} strokeWidth={strokeWidth} />
                </g>
            )
        }
    },
    {
        id: 'router',
        name: 'Router',
        category: 'network',
        type: 'circle',
        defaultWidth: 80,
        defaultHeight: 80,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <g>
                <circle cx={width / 2} cy={height / 2} r={(width - strokeWidth * 2) / 2} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                <path d={`M${width * 0.3} ${height * 0.3} L${width * 0.7} ${height * 0.7}`} stroke={stroke} strokeWidth={strokeWidth} />
                <path d={`M${width * 0.7} ${height * 0.3} L${width * 0.3} ${height * 0.7}`} stroke={stroke} strokeWidth={strokeWidth} />
                <path d={`M${width * 0.2} ${height * 0.5} L${width * 0.8} ${height * 0.5}`} stroke={stroke} strokeWidth={strokeWidth} />
                <path d={`M${width * 0.5} ${height * 0.2} L${width * 0.5} ${height * 0.8}`} stroke={stroke} strokeWidth={strokeWidth} />
            </g>
        ),
    },

    // === CONTAINERS ===
    {
        id: 'container_rect',
        name: 'Container',
        category: 'ui',
        type: 'rectangle',
        defaultWidth: 200,
        defaultHeight: 150,
        render: ({ width, height, strokeWidth, stroke }) => (
            <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2} height={height - strokeWidth * 2} rx={4} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="5,5" />
        ),
    },
    {
        id: 'browser_window',
        name: 'Browser',
        category: 'ui',
        type: 'rectangle',
        defaultWidth: 200,
        defaultHeight: 150,
        render: ({ width, height, strokeWidth, fill, stroke }) => (
            <g>
                <rect x={strokeWidth} y={strokeWidth} width={width - strokeWidth * 2} height={height - strokeWidth * 2} rx={4} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
                <line x1={strokeWidth} y1={30} x2={width - strokeWidth} y2={30} stroke={stroke} strokeWidth={strokeWidth} />
                <circle cx={20} cy={15} r={4} fill="#FF5F57" />
                <circle cx={35} cy={15} r={4} fill="#FFBD2E" />
                <circle cx={50} cy={15} r={4} fill="#28C840" />
            </g>
        ),
    },
];
