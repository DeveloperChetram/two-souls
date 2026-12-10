import { Model } from 'mongoose';
import { PlayerDocument } from '../../schemas/player.schema';
import { PlayersService } from './players.service';

describe('PlayersService', () => {
  it('strips clientId from findByRoom results', async () => {
    const rows = [
      { _id: '1', name: 'Alex', role: 'male', roomCode: 'a3f9-2c81-7d4b-9e01', clientId: 'secret-cid' },
    ];
    const lean = jest.fn(async () => rows);
    const select = jest.fn(() => ({ lean }));
    const find = jest.fn(() => ({ select }));

    const model = { find } as unknown as Model<PlayerDocument>;
    const service = new PlayersService(model);

    const result = await service.findByRoom('a3f9-2c81-7d4b-9e01');
    expect(select).toHaveBeenCalledWith('-clientId');
    expect(result).toEqual([
      { _id: '1', name: 'Alex', role: 'male', roomCode: 'a3f9-2c81-7d4b-9e01' },
    ]);
  });
});
