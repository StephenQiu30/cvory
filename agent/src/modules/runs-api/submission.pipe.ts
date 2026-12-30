import {
  BadRequestException,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';
import { submission, type Submission } from '../runs/index.js';

@Injectable()
export class SubmissionPipe implements PipeTransform<unknown, Submission> {
  transform(value: unknown): Submission {
    const parsed = submission.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException();
    }
    return parsed.data;
  }
}
