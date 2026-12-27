import type { ReactNode } from 'react';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { Table, proportional } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';

type Row = { id: string; cells: ReactNode[] };
type Props = { columns: (string | { name: string; isNumber: true })[]; rows: ReactNode[][] };

export function Rows({ columns, rows }: Props) {
  return (
    <Table
      data={rows.map((cells, id): Row => ({ id: String(id), cells }))}
      idKey="id"
      columns={columns.map((column, index) => {
        const name = typeof column === 'string' ? column : column.name;
        return {
          key: name,
          header: name,
          width: proportional(1, { minWidth: index === 0 ? 136 : 112 }),
          align: typeof column === 'string' ? 'start' : 'end',
          renderCell: ({ cells }: Row) =>
            typeof cells[index] === 'string' ? (
              <Text hasTabularNumbers>{cells[index]}</Text>
            ) : (
              cells[index]
            ),
        };
      })}
    />
  );
}

/** The same figures as a chart, for anyone who would rather read them. */
export function More({ title, ...table }: Props & { title: string }) {
  return (
    <Collapsible
      trigger={
        <Text size="sm" color="secondary">
          {title}
        </Text>
      }
      defaultIsOpen={false}
      chevronPosition="start"
    >
      <Rows {...table} />
    </Collapsible>
  );
}
